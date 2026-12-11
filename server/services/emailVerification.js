import crypto from 'crypto';
import { Resend } from 'resend';

function maskEmail(email = '') {
  const [local, domain] = String(email).split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

export function hashVerificationToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function generateVerificationTokenValue() {
  return crypto.randomBytes(32).toString('hex');
}

function formatFromAddress(rawFrom) {
  const cleaned = String(rawFrom || '').trim();
  if (!cleaned) return 'Compressor <onboarding@resend.dev>';
  if (cleaned.includes('<') && cleaned.includes('>')) return cleaned;
  return `Compressor <${cleaned}>`;
}

export function getResendConfig() {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = formatFromAddress(process.env.RESEND_FROM_EMAIL);
  const appUrl = (process.env.APP_URL || process.env.PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  return {
    configured: Boolean(apiKey),
    apiKey,
    fromEmail,
    appUrl,
  };
}

function buildVerificationEmailHtml({ userName, toEmail, verifyUrl }) {
  const safeName = String(userName || 'there').replace(/[<>&"]/g, '');
  const safeEmail = String(toEmail || '').replace(/[<>&"]/g, '');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify your email — Compressor</title>
</head>
<body style="margin:0; padding:0; background-color:#f8fafc; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc; padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px; background-color:#ffffff; border:1px solid #e2e8f0; border-radius:16px; overflow:hidden;">
          <tr>
            <td style="background-color:#F4511E; background:linear-gradient(135deg,#FF6D00 0%,#F4511E 100%); padding:20px 24px;">
              <span style="font-size:21px; font-weight:800; color:#ffffff; letter-spacing:-0.02em;">compressor</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px; color:#0f172a;">
              <h1 style="margin:0 0 12px; font-size:20px; line-height:1.3; color:#0f172a;">Welcome to Compressor!</h1>
              <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#334155;">
                Hi ${safeName}, thanks for creating an account with <strong>${safeEmail}</strong>. Please verify your email address to secure your account.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;">
                <tr>
                  <td align="center" bgcolor="#F4511E" style="border-radius:10px;">
                    <a href="${verifyUrl}" target="_blank" style="display:inline-block; padding:13px 26px; font-size:14px; font-weight:700; color:#ffffff; text-decoration:none; border-radius:10px;">
                      Verify Email
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px; font-size:12.5px; line-height:1.5; color:#475569;">
                <strong>Expiration:</strong> This verification link is valid for <strong>24 hours</strong>.
              </p>
              <p style="margin:0 0 16px; font-size:12px; line-height:1.5; color:#64748b;">
                If the button does not work, copy and paste this link into your browser:<br />
                <a href="${verifyUrl}" style="color:#F4511E; word-break:break-all;">${verifyUrl}</a>
              </p>
              <hr style="border:none; border-top:1px solid #e2e8f0; margin:18px 0;" />
              <p style="margin:0; font-size:12px; line-height:1.5; color:#94a3b8;">
                If you did not register an account on Compressor, you can safely ignore this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendVerificationEmailViaResend({ toEmail, userName, verifyUrl }) {
  const cfg = getResendConfig();
  if (!cfg.configured) {
    console.error('[EmailVerification] Resend not configured: missing RESEND_API_KEY');
    const err = new Error('Email provider is not configured on the server (missing RESEND_API_KEY).');
    err.statusCode = 503;
    err.code = 'PROVIDER_NOT_CONFIGURED';
    throw err;
  }

  const masked = maskEmail(toEmail);
  console.info(`[EmailVerification] Sending via Resend SDK to ${masked} from "${cfg.fromEmail}"`);

  const resend = new Resend(cfg.apiKey);
  const html = buildVerificationEmailHtml({ userName, toEmail, verifyUrl });

  let result;
  try {
    result = await resend.emails.send({
      from: cfg.fromEmail,
      to: [toEmail],
      subject: 'Verify your email address — Compressor',
      html,
    });
  } catch (networkErr) {
    console.error(`[EmailVerification] Resend SDK network error for ${masked}: ${networkErr.message}`);
    const err = new Error('Email provider temporarily unavailable. Please try again later.');
    err.statusCode = 503;
    err.code = 'PROVIDER_UNAVAILABLE';
    throw err;
  }

  const { data, error } = result || {};
  if (error || !data?.id) {
    const providerMsg = error?.message || 'Unknown Resend API error';
    const statusCode = Number(error?.statusCode) || 502;
    console.error(`[EmailVerification] Resend SDK error (${statusCode}) for ${masked}: ${providerMsg}`);

    if (statusCode === 429) {
      const err = new Error('Too many requests. Please try again later.');
      err.statusCode = 429;
      err.code = 'PROVIDER_RATE_LIMIT';
      throw err;
    }
    if (statusCode === 401 || statusCode === 403 || statusCode === 422) {
      const err = new Error(
        `Email delivery rejected by Resend (${providerMsg}). Check your RESEND_API_KEY and RESEND_FROM_EMAIL.`
      );
      err.statusCode = 502;
      err.code = 'PROVIDER_REJECTED';
      throw err;
    }
    const err = new Error('Email provider temporarily unavailable. Please try again later.');
    err.statusCode = 503;
    err.code = 'PROVIDER_UNAVAILABLE';
    throw err;
  }

  console.info(`[EmailVerification] Resend SDK accepted email id=${data.id} for ${masked}`);
  return { emailId: data.id };
}
