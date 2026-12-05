const nodemailer = require("nodemailer");

function isEmailConfigured() {
  if (process.env.BREVO_API_KEY) {
    return Boolean(process.env.BREVO_FROM_EMAIL);
  }
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character]);
}

async function sendEmail(to, subject, textContent, htmlContent) {
  if (!isEmailConfigured()) {
    const error = new Error("Email delivery is not configured.");
    error.code = "EMAIL_NOT_CONFIGURED";
    throw error;
  }

  if (process.env.BREVO_API_KEY) {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": process.env.BREVO_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: process.env.BREVO_FROM_NAME || "Kabsuhayan",
          email: process.env.BREVO_FROM_EMAIL,
        },
        to: [{ email: to }],
        subject,
        textContent,
        htmlContent,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.message || `Brevo email API returned HTTP ${response.status}.`);
    }
    return;
  }

  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number.");
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text: textContent,
    html: htmlContent,
  });
}

async function sendPasswordResetEmail(to, resetUrl) {
  const safeUrl = escapeHtml(resetUrl);
  const textContent = `Use this link to reset your Kabsuhayan password. It expires in 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`;
  const htmlContent = `<p>Use this link to reset your Kabsuhayan password. It expires in 30 minutes:</p><p><a href="${safeUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`;
  return sendEmail(to, "Reset your Kabsuhayan password", textContent, htmlContent);
}

async function sendPasswordResetCodeEmail(to, code) {
  const textContent = `Your Kabsuhayan password reset code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`;
  const htmlContent = `<p>Your Kabsuhayan password reset code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:6px">${escapeHtml(code)}</p><p>It expires in 10 minutes. If you did not request this, you can ignore this email.</p>`;
  return sendEmail(to, "Your Kabsuhayan password reset code", textContent, htmlContent);
}

module.exports = { isEmailConfigured, sendPasswordResetEmail, sendPasswordResetCodeEmail };
