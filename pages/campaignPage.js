import { expect } from '@playwright/test';

export class CampaignPage {

  constructor(page) {

  this.page = page;

  this.form = page.getByRole('region', {
    name: 'Book your test ride now'
  });

  this.firstNameInput =
    this.form.locator('#firstName');

  this.lastNameInput =
    this.form.locator('#lastName');

  this.emailInput =
    this.form.locator('#emailId');

  this.mobileInput =
    this.form.locator('#mobileNo');

  this.pincodeInput =
    this.form.locator('#pincode');

  this.countryDropdown =
    this.form.locator('button').first();

  this.termsCheckbox =
    this.form.getByRole('checkbox');

  this.submitButton =
    this.form.getByRole('button', {
      name: /submit/i
    });

  this.verifyButton =
    page.getByRole('button', {
      name: /verify/i
    });
}

  async navigate() {

    await this.page.goto(
      'https://flyingflea.royalenfield.com/in/en/motorcycles/c6/campaign/',
      {
        waitUntil: 'domcontentloaded',
        timeout: 120000
      }
    );

    await this.page.waitForLoadState(
      'networkidle'
    );

    console.log(
      'Campaign page loaded successfully'
    );
  }

  async fillCampaignForm(user) {

    await this.firstNameInput.fill(
      user.firstName
    );

    await this.lastNameInput.fill(
      user.lastName
    );

    await this.countryDropdown.click();

    await this.page
      .getByRole('option', {
        name: user.country
      })
      .click();

    await this.emailInput.fill(
      user.email
    );

    await this.mobileInput.fill(
      user.mobile
    );

    await this.pincodeInput.fill(
      user.pincode
    );

    await this.termsCheckbox.check();

    console.log(
      'Campaign form filled'
    );
  }

  async submitForm() {

    const submitResponses = [];

    const collectResponse = response => {

      if (
        response.url().includes(
          '/v3/leads/flying-flea/submit'
        ) &&
        response.request().method() === 'POST'
      ) {
        submitResponses.push(response);
      }
    };

    this.page.on(
      'response',
      collectResponse
    );

    await this.submitButton.click();

    try {

      await expect
        .poll(
          () =>
            submitResponses.some(
              response =>
                response.status() === 200
            ),
          {
            timeout: 30000
          }
        )
        .toBeTruthy();

    } finally {

      this.page.off(
        'response',
        collectResponse
      );
    }

    console.log(
      'Campaign submit API statuses:',
      submitResponses.map(
        response => response.status()
      )
    );
  }

  async waitForManualOtpEntry() {

  console.log(
    'Enter OTP manually in browser'
  );

  console.log('Waiting for OTP...');

  await expect(
    this.verifyButton
  ).toBeEnabled({
    timeout: 120000
  });

  console.log('Verify button is enabled');

  console.log(
    'OTP entered manually'
  );
}

  async verifyOtp() {

  await expect(
    this.verifyButton
  ).toBeEnabled({
    timeout: 120000
  });

  console.log(
    'Verify button enabled'
  );

  const verifyResponses = [];

  const collectVerifyResponse =
    response => {

      if (
        response.url().includes(
          'otp-validation-sec'
        )
      ) {
        verifyResponses.push(response);
      }
    };

  this.page.on(
    'response',
    collectVerifyResponse
  );

  await this.verifyButton.click();

  console.log(
    'Verify button clicked'
  );

  try {

    await expect
      .poll(
        () =>
          verifyResponses.some(
            response =>
              response.status() === 200
          ),
        {
          timeout: 30000
        }
      )
      .toBeTruthy();

  } finally {

    this.page.off(
      'response',
      collectVerifyResponse
    );
  }

  console.log(
    'Verify OTP API statuses:',
    verifyResponses.map(
      response => response.status()
    )
  );

  expect(
    verifyResponses.map(
      response => response.status()
    )
  ).toContain(200);
}
}