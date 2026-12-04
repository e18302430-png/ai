import "dotenv/config";

const env = (k: string, d = "") => (process.env[k] ?? d).trim();

export const config = {
  model: env("POWER_MODEL", "claude-opus-5-5"),

  agency: {
    name: env("AGENCY_NAME", "POWER"),
    senderName: env("SENDER_NAME"),
    senderTitle: env("SENDER_TITLE", "Founder"),
    website: env("AGENCY_WEBSITE"),
    phone: env("AGENCY_PHONE"),
    // CAN-SPAM requires a valid physical postal address in every commercial email.
    postalAddress: env("AGENCY_POSTAL_ADDRESS"),
    bookingLink: env("BOOKING_LINK"),
  },

  smtp: {
    host: env("SMTP_HOST", "smtp.gmail.com"),
    port: Number(env("SMTP_PORT", "465")),
    user: env("SMTP_USER"),
    pass: env("SMTP_PASS"),
    from: env("SMTP_FROM") || env("SMTP_USER"),
    replyTo: env("REPLY_TO"),
  },

  // Where the generated previews are hosted, e.g. https://previews.yourdomain.com
  previewBaseUrl: env("PREVIEW_BASE_URL").replace(/\/$/, ""),

  dailySendLimit: Number(env("DAILY_SEND_LIMIT", "30")),
  minDelaySeconds: Number(env("MIN_DELAY_SECONDS", "45")),
  maxDelaySeconds: Number(env("MAX_DELAY_SECONDS", "120")),

  dataDir: env("DATA_DIR", "data"),
  previewDir: env("PREVIEW_DIR", "previews"),
};

export function requireSendConfig() {
  const missing: string[] = [];
  if (!config.smtp.user) missing.push("SMTP_USER");
  if (!config.smtp.pass) missing.push("SMTP_PASS");
  if (!config.agency.senderName) missing.push("SENDER_NAME");
  if (!config.agency.postalAddress) missing.push("AGENCY_POSTAL_ADDRESS");
  if (!config.previewBaseUrl) missing.push("PREVIEW_BASE_URL");
  if (missing.length) {
    throw new Error(`Missing settings in .env for sending: ${missing.join(", ")}`);
  }
}
