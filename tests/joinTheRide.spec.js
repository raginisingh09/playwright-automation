import { test } from '@playwright/test';

import { JoinTheRidePage } from '../pages/JoinTheRidePage';
import {
  buildJoinTheRideUser,
  JOIN_THE_RIDE_EMAIL_OTP_COUNTRIES
} from '../test-data/joinTheRideData';

test.describe.configure({ mode: 'serial' });

test.describe('Join the Ride Flow (email OTP countries)', () => {
  // Form fill + email delivery + one possible resend fits well inside 6 minutes.
  test.setTimeout(6 * 60 * 1000);

  for (const countryName of JOIN_THE_RIDE_EMAIL_OTP_COUNTRIES) {
    test(`submit Join the Ride form - ${countryName}`, async ({ page }) => {
      const joinTheRidePage = new JoinTheRidePage(page);
      const user = buildJoinTheRideUser(countryName);

      await test.step('Open Join the Ride form', async () => {
        await joinTheRidePage.navigateToCountryHomePage(countryName);
        await joinTheRidePage.selectSiteCountry(countryName);
        await joinTheRidePage.openJoinTheRideForm();
      });

      const otpRequestedAt = new Date();

      await test.step('Fill and submit form', async () => {
        await joinTheRidePage.completeJoinTheRide(user, countryName);
      });

      await test.step('Enter OTP', async () => {
        // The email-otp-check project has already confirmed the inbox works.
        await joinTheRidePage.enterOtpFromEmail(user.email, otpRequestedAt);
      });

      await test.step('Verify OTP', async () => {
        await joinTheRidePage.verifyOtp();
      });
    });
  }
});
