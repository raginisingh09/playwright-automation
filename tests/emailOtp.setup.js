import { test } from '@playwright/test';

import { verifyEmailOtpInbox } from '../utils/emailOtpReader';

// Runs before Join the Ride (see playwright.config.js). If the OTP inbox is
// missing or the login fails, this test fails and Join the Ride is skipped,
// so no form is submitted without a way to read its OTP.
test('email OTP inbox is configured and reachable', async () => {
  await verifyEmailOtpInbox();
  console.log(`Email OTP inbox ready: ${process.env.OTP_EMAIL_USER}`);
});
