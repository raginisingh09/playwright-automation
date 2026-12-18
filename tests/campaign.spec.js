import { test } from '@playwright/test';

import { CampaignPage }
  from '../pages/campaignPage';

import { CAMPAIGN_USER }
  from '../test-data/campaignData';

test.describe(
  'Campaign Flow',
  () => {

    test.setTimeout(0);

    test(
      'Submit Campaign Lead Form',
      async ({ page }) => {

        const campaignPage =
          new CampaignPage(page);

        await campaignPage.navigate();

        await campaignPage.fillCampaignForm(
          CAMPAIGN_USER
        );

        await campaignPage.submitForm();

        await campaignPage.waitForManualOtpEntry();

        await campaignPage.verifyOtp();
      }
    );
  }
);