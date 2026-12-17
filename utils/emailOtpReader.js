import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';

/**
 * Reads OTP codes from a test mailbox (Gmail by default) over IMAP.
 *
 * Settings come from environment variables (see .env.example):
 *   OTP_EMAIL_USER          test mailbox login, e.g. ff.stage.qa@gmail.com
 *   OTP_EMAIL_APP_PASSWORD  Gmail App Password (not the normal password)
 *   OTP_EMAIL_HOST          default imap.gmail.com
 *   OTP_EMAIL_PORT          default 993
 *   OTP_EMAIL_MAILBOXES     folders to search, default "INBOX,[Gmail]/Spam"
 *   OTP_EMAIL_REGEX         optional regex with one capture group for the code
 */

const DEFAULT_OTP_LENGTH = 6;

export function isEmailOtpConfigured() {
  return getMissingEmailOtpSettings().length === 0;
}

export function getMissingEmailOtpSettings() {
  return ['OTP_EMAIL_USER', 'OTP_EMAIL_APP_PASSWORD'].filter(name => !process.env[name]);
}

/**
 * Logs in to the test inbox and opens INBOX, to prove the settings work
 * before any test submits a form. Throws a readable error if not.
 */
export async function verifyEmailOtpInbox() {
  const missing = getMissingEmailOtpSettings();

  if (missing.length > 0) {
    throw new Error(
      `Email OTP inbox is not configured. Missing in .env: ${missing.join(', ')}. ` +
        'Copy .env.example to .env and fill it in.'
    );
  }

  const client = createImapClient();

  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Could not log in to the OTP inbox ${process.env.OTP_EMAIL_USER}: ` +
        `${error.responseText || error.message}. ` +
        'Check the address, that IMAP is on, and that OTP_EMAIL_APP_PASSWORD is a Gmail App Password.'
    );
  }

  try {
    const lock = await client.getMailboxLock('INBOX');
    lock.release();
  } finally {
    await client.logout().catch(() => {});
  }
}

function createImapClient() {
  return new ImapFlow({
    host: process.env.OTP_EMAIL_HOST || 'imap.gmail.com',
    port: Number(process.env.OTP_EMAIL_PORT || 993),
    secure: true,
    auth: {
      user: process.env.OTP_EMAIL_USER,
      pass: process.env.OTP_EMAIL_APP_PASSWORD
    },
    logger: false
  });
}

/**
 * Builds a unique address that still lands in the test inbox, using Gmail
 * plus-addressing: ff.stage.qa@gmail.com -> ff.stage.qa+jtr-us-1733212345@gmail.com
 */
export function buildPlusAddress(tag) {
  const baseEmail = process.env.OTP_EMAIL_USER;

  if (!baseEmail) {
    throw new Error('OTP_EMAIL_USER is not set. Copy .env.example to .env and fill it in.');
  }

  const [localPart, domain] = baseEmail.split('@');
  const safeTag = String(tag).toLowerCase().replace(/[^a-z0-9-]/g, '');

  return `${localPart}+${safeTag}-${Date.now()}@${domain}`;
}

/**
 * Waits for an OTP email sent to `to` after `since`, and returns the code.
 */
export async function getEmailOtp({
  to,
  since,
  timeoutMs = 90000,
  pollIntervalMs = 5000,
  otpLength = DEFAULT_OTP_LENGTH
}) {
  if (!isEmailOtpConfigured()) {
    throw new Error(
      'Email OTP reader is not configured. Set OTP_EMAIL_USER and OTP_EMAIL_APP_PASSWORD in .env.'
    );
  }

  // Allow for small clock differences between this machine and the mail server.
  const notBefore = new Date(since.getTime() - 60000);
  const deadline = Date.now() + timeoutMs;
  const mailboxes = (process.env.OTP_EMAIL_MAILBOXES || 'INBOX,[Gmail]/Spam')
    .split(',')
    .map(mailbox => mailbox.trim())
    .filter(Boolean);

  const client = createImapClient();

  await client.connect();

  try {
    while (Date.now() < deadline) {
      for (const mailbox of mailboxes) {
        const otp = await findOtpInMailbox(client, mailbox, { to, notBefore, otpLength });

        if (otp) {
          return otp;
        }
      }

      await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
    }
  } finally {
    await client.logout().catch(() => {});
  }

  throw new Error(
    `No OTP email for ${to} arrived within ${Math.round(timeoutMs / 1000)}s (searched: ${mailboxes.join(', ')}).`
  );
}

async function findOtpInMailbox(client, mailbox, { to, notBefore, otpLength }) {
  let lock;

  try {
    lock = await client.getMailboxLock(mailbox);
  } catch {
    // Folder does not exist for this account (e.g. no Spam folder); skip it.
    return null;
  }

  try {
    // IMAP SINCE only compares dates, so filter by exact time below.
    const uids = await client.search({ since: notBefore, to }, { uid: true });

    if (!uids || uids.length === 0) {
      return null;
    }

    // Newest first, so a resent OTP wins over the original one.
    for (const uid of [...uids].sort((a, b) => b - a)) {
      const message = await client.fetchOne(
        uid,
        { source: true, internalDate: true },
        { uid: true }
      );

      if (!message || new Date(message.internalDate) < notBefore) {
        continue;
      }

      const parsed = await simpleParser(message.source);

      if (!isAddressedTo(parsed, to)) {
        continue;
      }

      const otp = extractOtp(
        [parsed.subject, parsed.text, htmlToText(parsed.html)].filter(Boolean).join('\n'),
        otpLength
      );

      if (otp) {
        return otp;
      }
    }

    return null;
  } finally {
    lock.release();
  }
}

function isAddressedTo(parsed, to) {
  const wanted = to.toLowerCase();
  const recipients = [parsed.to, parsed.cc]
    .flatMap(field => (Array.isArray(field) ? field : field ? [field] : []))
    .flatMap(field => field.value || [])
    .map(address => (address.address || '').toLowerCase());

  return recipients.includes(wanted);
}

function htmlToText(html) {
  if (!html) {
    return '';
  }

  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * Pulls the OTP out of the email text.
 * 1. OTP_EMAIL_REGEX from .env, if set (first capture group is the code).
 * 2. A code that follows words like "OTP", "code" or "verification code".
 * 3. Any standalone code of the right length that contains a digit.
 */
export function extractOtp(text, otpLength = DEFAULT_OTP_LENGTH) {
  if (!text) {
    return null;
  }

  if (process.env.OTP_EMAIL_REGEX) {
    const match = text.match(new RegExp(process.env.OTP_EMAIL_REGEX, 'i'));
    return match?.[1] ?? null;
  }

  const code = `([A-Za-z0-9]{${otpLength}})`;
  const nearKeyword = new RegExp(
    `(?:otp|one[\\s-]?time\\s+(?:password|passcode|code)|verification\\s+code|passcode|code)` +
      `[^A-Za-z0-9]{0,40}(?:is[^A-Za-z0-9]{0,10})?${code}(?![A-Za-z0-9])`,
    'i'
  );
  const keywordMatch = text.match(nearKeyword);

  if (keywordMatch && /\d/.test(keywordMatch[1])) {
    return keywordMatch[1];
  }

  const standalone = new RegExp(`(?<![A-Za-z0-9])(?=[A-Za-z0-9]*\\d)${code}(?![A-Za-z0-9])`);
  const standaloneMatch = text.match(standalone);

  return standaloneMatch?.[1] ?? null;
}
