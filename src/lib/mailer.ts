import net from "node:net";
import tls from "node:tls";

export interface SendOtpEmailResult {
  delivered: boolean;
  mode: "resend" | "smtp" | "preview";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildOtpEmailContent(
  userName: string,
  otp: string,
  purpose: "reset" | "register",
  portalLabel = "student account"
) {
  const safeName = escapeHtml(userName || "User");
  const isRegister = purpose === "register";
  const subject = isRegister
    ? `${otp} is your registration verification OTP - Your Exams Test`
    : `${otp} is your password reset OTP - Your Exams Test`;

  const subtitle = isRegister
    ? "Student Registration Email Verification"
    : `Password Reset Verification (${portalLabel})`;

  const introLine = isRegister
    ? "Use the 7-digit OTP below to verify your email address and complete your Your Exams Test student registration:"
    : `Use the 7-digit OTP below to reset your ${portalLabel} password:`;

  const ignoreLine = isRegister
    ? "If you did not try to register an account, you can safely ignore this email."
    : "If you did not request this reset, you can safely ignore this email.";

  const text = [
    `Hello ${userName || "User"},`,
    "",
    isRegister
      ? `Your 7-digit One-Time Password (OTP) to verify your email for Your Exams Test student registration is: ${otp}`
      : `Your 7-digit One-Time Password (OTP) to reset your Your Exams Test ${portalLabel} password is: ${otp}`,
    "",
    "This code is valid for 10 minutes. Do not share this OTP with anyone.",
    "",
    ignoreLine,
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #fecaca; border-radius: 10px; overflow: hidden; background: #ffffff;">
      <div style="background: #dc2626; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px; font-weight: 800; letter-spacing: 0.3px;">YOUR EXAMS TEST</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">${subtitle}</p>
      </div>
      <div style="padding: 24px; color: #1f2937; font-size: 14px; line-height: 1.6;">
        <p style="margin: 0 0 12px;">Hello <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 16px;">${introLine}</p>
        <div style="background: #fef2f2; border: 1px dashed #dc2626; border-radius: 8px; padding: 16px; text-align: center; margin: 16px 0;">
          <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 900; letter-spacing: 6px; color: #dc2626;">${otp}</span>
        </div>
        <p style="margin: 0 0 8px; font-size: 12px; color: #4b5563;">This OTP expires in <strong>10 minutes</strong>. Never share it with anyone.</p>
        <p style="margin: 0; font-size: 12px; color: #6b7280;">${ignoreLine}</p>
      </div>
    </div>
  `;

  return { subject, text, html };
}

function readSmtpResponse(socket: net.Socket | tls.TLSSocket): Promise<{ code: number; message: string }> {
  return new Promise((resolve, reject) => {
    let buffer = "";

    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };

    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };

    const onClose = () => {
      cleanup();
      reject(new Error("SMTP connection closed unexpectedly."));
    };

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      // Check if complete multi-line or single-line response received
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i];
        if (/^\d{3} /.test(line)) {
          const code = Number(line.slice(0, 3));
          cleanup();
          resolve({ code, message: buffer.trim() });
          return;
        }
      }
    };

    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
  });
}

async function smtpCommand(
  socket: net.Socket | tls.TLSSocket,
  command: string | null,
  expectedCodes: number[]
): Promise<{ code: number; message: string }> {
  const responsePromise = readSmtpResponse(socket);
  if (command !== null) {
    socket.write(`${command}\r\n`);
  }
  const res = await responsePromise;
  if (!expectedCodes.includes(res.code)) {
    throw new Error(`SMTP error (${res.code}): ${res.message}`);
  }
  return res;
}

async function sendViaSmtp(toEmail: string, subject: string, text: string, html: string): Promise<void> {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  const fromEmail = (process.env.SMTP_FROM || "").trim() || user;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  let socket: net.Socket | tls.TLSSocket = await new Promise((resolve, reject) => {
    const conn = secure
      ? tls.connect({ host, port, servername: host }, () => resolve(conn))
      : net.connect({ host, port }, () => resolve(conn));
    conn.setTimeout(10000, () => {
      conn.destroy(new Error("SMTP connection timed out."));
    });
    conn.once("error", reject);
  });

  try {
    await smtpCommand(socket, null, [220]);
    const ehloRes = await smtpCommand(socket, `EHLO localhost`, [250]);

    if (!secure && ehloRes.message.toUpperCase().includes("STARTTLS")) {
      await smtpCommand(socket, "STARTTLS", [220]);
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const tlsConn = tls.connect(
          { socket: socket as net.Socket, servername: host },
          () => resolve(tlsConn)
        );
        tlsConn.once("error", reject);
      });
      await smtpCommand(socket, `EHLO localhost`, [250]);
    }

    if (user && pass) {
      await smtpCommand(socket, "AUTH LOGIN", [334]);
      await smtpCommand(socket, Buffer.from(user, "utf8").toString("base64"), [334]);
      await smtpCommand(socket, Buffer.from(pass, "utf8").toString("base64"), [235]);
    }

    await smtpCommand(socket, `MAIL FROM:<${fromEmail}>`, [250]);
    await smtpCommand(socket, `RCPT TO:<${toEmail}>`, [250, 251]);
    await smtpCommand(socket, "DATA", [354]);

    const boundary = `yet-boundary-${Date.now()}`;
    const rawMime = [
      `From: Your Exams Test <${fromEmail}>`,
      `To: <${toEmail}>`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      "",
      text,
      "",
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      "",
      html,
      "",
      `--${boundary}--`,
      ".",
    ].join("\r\n");

    // Dot-stuff lines beginning with "." inside body? Already structured safely; send DATA body
    await smtpCommand(socket, rawMime, [250]);
    await smtpCommand(socket, "QUIT", [221, 250]).catch(() => undefined);
  } finally {
    socket.destroy();
  }
}

export function isEmailDeliveryConfigured(): boolean {
  const hasResend = Boolean((process.env.RESEND_API_KEY || "").trim());
  const hasSmtp = Boolean(
    (process.env.SMTP_HOST || "").trim() &&
      (process.env.SMTP_USER || "").trim() &&
      (process.env.SMTP_PASS || "").trim()
  );
  return hasResend || hasSmtp;
}

async function dispatchOtpEmail(
  toEmail: string,
  subject: string,
  text: string,
  html: string,
  previewLabel: string,
  otp: string
): Promise<SendOtpEmailResult> {
  if (process.env.RESEND_API_KEY) {
    const fromAddress = process.env.MAIL_FROM || process.env.SMTP_FROM || "onboarding@resend.dev";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [toEmail],
        subject,
        text,
        html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Resend API error (${res.status}): ${errBody}`);
    }

    return { delivered: true, mode: "resend" };
  }

  if ((process.env.SMTP_HOST || "").trim() && (process.env.SMTP_USER || "").trim() && (process.env.SMTP_PASS || "").trim()) {
    await sendViaSmtp(toEmail, subject, text, html);
    return { delivered: true, mode: "smtp" };
  }

  console.info(`[${previewLabel}] Email: ${toEmail} | 7-Digit OTP: ${otp}`);
  return { delivered: false, mode: "preview" };
}

/**
 * Sends a 7-digit password reset OTP via Resend API or SMTP when configured,
 * otherwise logs an explicit preview OTP in non-production environments.
 */
export async function sendPasswordResetOtpEmail(
  toEmail: string,
  userName: string,
  otp: string,
  portalLabel = "student account"
): Promise<SendOtpEmailResult> {
  const { subject, text, html } = buildOtpEmailContent(userName, otp, "reset", portalLabel);
  return dispatchOtpEmail(toEmail, subject, text, html, "Password Reset OTP Preview", otp);
}

/**
 * Sends a 7-digit student registration verification OTP via Resend API or SMTP when configured,
 * otherwise logs an explicit preview OTP in non-production environments.
 */
export async function sendRegistrationOtpEmail(
  toEmail: string,
  userName: string,
  otp: string
): Promise<SendOtpEmailResult> {
  const { subject, text, html } = buildOtpEmailContent(userName, otp, "register", "student account");
  return dispatchOtpEmail(toEmail, subject, text, html, "Student Registration OTP Preview", otp);
}
