import { buildPlusAddress, isEmailOtpConfigured } from '../utils/emailOtpReader';

/**
 * Countries where Join the Ride is live and the OTP is sent by email.
 * Add a country here when it goes live (it also needs a home URL in
 * JoinTheRidePage.homeUrls). India uses mobile OTP and is handled separately.
 */
export const JOIN_THE_RIDE_EMAIL_OTP_COUNTRIES = [
  'United States'
];

export const JOIN_THE_RIDE_USER = {
  firstName: 'ragini',
  lastName: 'singh',
  email: 'shiransingh1251@gmail.com',
  mobile: '9569736649',
  city: 'chandauli',
  pincode: '560041',
  dob: '2008-05-15'
};

/**
 * Returns form data for one run. When the email OTP reader is configured,
 * each run gets a unique +tag address in the test inbox so the test can
 * read its own OTP.
 */
export function buildJoinTheRideUser(countryName = '') {
  const user = { ...JOIN_THE_RIDE_USER };

  if (isEmailOtpConfigured()) {
    user.email = buildPlusAddress(`jtr-${countryName || 'user'}`);
  }

  return user;
}
