import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import { env, getSmtpConfig } from '../config/env.js';
import { ApiError } from './helpers.js';

const cleanHeader = (v) => String(v || '').replace(/[\r\n]+/g, ' ').trim();
const dotStuff = (s) => String(s).replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');

function createSmtpReader(socket) {
  let buf = '';
  let lines = [];
  let waitResolve = null;
  let waitReject = null;
  let closedErr = null;

  const onData = (chunk) => {
    buf += chunk.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\r\n')) !== -1 || (idx = buf.indexOf('\n')) !== -1) {
      const sepLen = buf[idx] === '\r' ? 2 : 1;
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + sepLen);
      lines.push(line);
      // RFC 5321 final line of a reply has a space (or EOL) at index 3, continuation has '-'
      if (/^\d{3}( |$)/.test(line)) {
        const res = { code: Number(line.slice(0, 3)), lines };
        lines = [];
        if (waitResolve) {
          const resolve = waitResolve;
          waitResolve = null;
          waitReject = null;
          resolve(res);
        }
      }
    }
  };
  const onFail = (err) => {
    closedErr = err || new Error('SMTP connection closed');
    if (waitReject) {
      const reject = waitReject;
      waitResolve = null;
      waitReject = null;
      reject(closedErr);
    }
  };
  const onClose = () => onFail(new Error('SMTP connection closed unexpectedly'));

  socket.on('data', onData);
  socket.on('error', onFail);
  socket.on('close', onClose);

  return {
    read() {
      if (closedErr) return Promise.reject(closedErr);
      return new Promise((resolve, reject) => {
        waitResolve = resolve;
        waitReject = reject;
      });
    },
    detach() {
      socket.off('data', onData);
      socket.off('error', onFail);
      socket.off('close', onClose);
    },
  };
}

function connectSocket(host, port, useTls) {
  return new Promise((resolve, reject) => {
    const socket = useTls
      ? tls.connect({ host, port, servername: host })
      : net.connect({ host, port });
    const event = useTls ? 'secureConnect' : 'connect';
    const onError = (err) => reject(err);
    socket.setTimeout(12000, () => {
      socket.destroy(new Error('SMTP connection timed out'));
    });
    socket.once('error', onError);
    socket.once(event, () => {
      socket.off('error', onError);
      resolve(socket);
    });
  });
}

function upgradeTls(socket, host) {
  return new Promise((resolve, reject) => {
    const secure = tls.connect({ socket, servername: host });
    const onError = (err) => reject(err);
    secure.setTimeout(12000, () => {
      secure.destroy(new Error('SMTP TLS upgrade timed out'));
    });
    secure.once('error', onError);
    secure.once('secureConnect', () => {
      secure.off('error', onError);
      resolve(secure);
    });
  });
}

async function expect(reader, socket, cmd, expected) {
  if (cmd !== null) socket.write(cmd + '\r\n');
  const res = await reader.read();
  const ok = Array.isArray(expected) ? expected.includes(res.code) : res.code === expected;
  if (!ok) {
    throw new Error(`SMTP error ${res.code}: ${res.lines.join(' ')}`);
  }
  return res;
}

async function sendSmtpMessage({ host, port, user, pass, fromName, to, subject, text, html }) {
  const implicitTls = Number(port) === 465;
  let socket = await connectSocket(host, Number(port), implicitTls);
  let encrypted = implicitTls;
  let reader = createSmtpReader(socket);

  try {
    await expect(reader, socket, null, 220);
    let ehlo = await expect(reader, socket, 'EHLO glamarc.local', 250);

    if (!encrypted && ehlo.lines.some((l) => /\bSTARTTLS\b/i.test(l))) {
      await expect(reader, socket, 'STARTTLS', 220);
      reader.detach();
      socket = await upgradeTls(socket, host);
      encrypted = true;
      reader = createSmtpReader(socket);
      ehlo = await expect(reader, socket, 'EHLO glamarc.local', 250);
    }

    const allowPlainTest =
      process.env.NODE_ENV === 'test' &&
      process.env.SMTP_ALLOW_PLAIN === 'true' &&
      host === '127.0.0.1';
    if (!encrypted && !allowPlainTest) {
      throw new Error('SMTP server does not support TLS encryption');
    }

    await expect(reader, socket, 'AUTH LOGIN', 334);
    await expect(reader, socket, Buffer.from(user, 'utf8').toString('base64'), 334);
    await expect(reader, socket, Buffer.from(pass, 'utf8').toString('base64'), 235);

    const safeFromName = cleanHeader(fromName).replace(/["\\]/g, '');
    const safeUser = cleanHeader(user);
    const safeTo = cleanHeader(to);
    const safeSubject = cleanHeader(subject);
    const boundary = `glam_${crypto.randomBytes(12).toString('hex')}`;
    const messageId = `<${crypto.randomBytes(12).toString('hex')}@glamarc.in>`;

    await expect(reader, socket, `MAIL FROM:<${safeUser}>`, 250);
    await expect(reader, socket, `RCPT TO:<${safeTo}>`, [250, 251]);
    await expect(reader, socket, 'DATA', 354);

    const payload = [
      `From: "${safeFromName}" <${safeUser}>`,
      `To: <${safeTo}>`,
      `Subject: ${safeSubject}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: ${messageId}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="utf-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(text),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset="utf-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(html),
      '',
      `--${boundary}--`,
      '.',
    ].join('\r\n');

    await expect(reader, socket, payload, 250);
    socket.write('QUIT\r\n');
  } finally {
    reader.detach();
    socket.end();
  }
}

export async function sendOtpEmail({ to, otp, purpose = 'login' }) {
  const smtp = getSmtpConfig();
  const isReg = purpose === 'register';
  if (!smtp.configured) {
    if (env.isProd) {
      throw new ApiError(
        503,
        'Email OTP is not configured yet. Please sign in with Password or set SMTP_EMAIL and SMTP_APP_PASSWORD.'
      );
    }
    console.info(`[GLAMARC DEV OTP] ${isReg ? 'Verify' : 'Login'} code for ${to}: ${otp} (valid 10m)`);
    return { delivered: false, devMode: true };
  }

  const subject = isReg
    ? `${otp} is your Glamarc email verification code`
    : `${otp} is your Glamarc login code`;
  const heading = isReg ? 'Verify Your Email' : 'Your Login OTP';
  const intro = isReg
    ? 'Use the 6-digit code below to verify your email and complete your Glamarc account.'
    : 'Use the 6-digit code below to sign in to your Glamarc account.';
  const text = [
    'Glamarc — Shine in Your Own Way',
    '',
    `Your 6-digit ${isReg ? 'verification' : 'login'} code is: ${otp}`,
    '',
    'This code expires in 10 minutes. If you did not request it, you can safely ignore this email.',
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#F4ECDF;font-family:Poppins,Arial,sans-serif;color:#14213D;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#FBF7F0;border-radius:16px;border:1px solid rgba(75,23,109,0.14);overflow:hidden;">
      <tr>
        <td style="padding:28px 24px;text-align:center;background:#F8C8DC;">
          <div style="font-family:Georgia,serif;font-size:32px;font-weight:700;letter-spacing:0.04em;color:#000000;">Glamarc</div>
          <div style="font-size:12px;color:#4B176D;margin-top:4px;letter-spacing:0.08em;text-transform:uppercase;">Shine in Your Own Way</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 24px;text-align:center;">
          <h1 style="margin:0 0 10px;font-size:20px;color:#4B176D;">${heading}</h1>
          <p style="margin:0 0 20px;font-size:14px;color:#4A5568;line-height:1.5;">${intro}</p>
          <div style="display:inline-block;padding:14px 28px;border-radius:12px;background:#4B176D;color:#F8C8DC;font-size:30px;font-weight:700;letter-spacing:8px;">${otp}</div>
          <p style="margin:20px 0 0;font-size:12px;color:#4A5568;">This code expires in <strong>10 minutes</strong>.<br/>Do not share this code with anyone.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  try {
    await sendSmtpMessage({ ...smtp, to, subject, text, html });
  } catch (err) {
    if (/535|Username and Password not accepted/i.test(err?.message || '')) {
      throw new ApiError(
        502,
        'Gmail rejected SMTP credentials. Check SMTP_EMAIL and your 16-character Google App Password in server/.env.'
      );
    }
    throw err;
  }
  return { delivered: true, devMode: false };
}
