// Sends e-mail through SMTP (nodemailer). Settings come from the environment, never from the code.
const nodemailer = require('nodemailer');

let transporter;
const configured = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

async function sendMail({ to, subject, text, html }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || ''))) throw new Error('Invalid recipient');
  if (process.env.NODE_ENV === 'test') { (global.__mails = global.__mails || []).push({ to, subject, text, html }); return; }
  if (!configured()) {
    if (process.env.NODE_ENV === 'production') throw new Error('Email service is not configured');
    console.log(`\n[mail not sent - SMTP not set] To: ${to}\nSubject: ${subject}\n${text}\n`); // local development only
    return;
  }
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text, html });
}

module.exports = { sendMail, configured };
