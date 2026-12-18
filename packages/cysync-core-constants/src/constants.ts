const defaultConstants = {
  linuxPermissionScript:
    'wget -q -O - https://raw.githubusercontent.com/Cypherock/cysync-scripts/main/configure-usb.sh | sudo bash',
  appDownloadLink: 'https://cypherock.com/go',
  walletConnectProjectId: '892cb46355562fd3e2d37d2361f44c1d',
  privacyPolicyLink: 'https://www.cypherock.com/privacy',
  termsOfUseLink: 'https://www.cypherock.com/terms',
  tutorialLink:
    'https://youtube.com/playlist?list=PL0db5IfQ4iyo7GxBtFVBxxvanAngjdjLn&feature=shared',
  privateSendLearnMoreLink: 'https://houdini.com/product/private-send',
  inheritance: {
    learnMore: 'https://www.cypherock.com/cypherock-cover',
    termsOfServiceLink: 'https://www.cypherock.com/cover-terms',
    privacyPolicyLink: 'https://www.cypherock.com/cover-privacy',
    silverPlanPurchaseTutorialLink: 'https://youtu.be/tcWUUG1WkdY',
    silverPlanPurchaseLink:
      'https://www.cypherock.com/product/cypherock-cover/',
    goldPlanPurchaseTutorialLink: 'https://youtu.be/8DU41tEHy4w',
    goldPlanPurchaseLink: 'https://www.cypherock.com/product/cypherock-cover/',
    goldPlanMessageTutorialVideo: 'https://youtu.be/JK28Xy6dr44',
    estateRecoverySuccessVideo: 'https://youtu.be/_B5fyazyW88',
    maxUserDetailsInputLength: 50,
    cantonLink: 'https://cypherock.com/canton',
    billing: {
      pricePerYear: 14900,
      currency: 'USD',
      minYears: 1,
      maxYears: 5,
      defaultYears: 1,
      statusPollIntervalMs: 4000,
    },
  },
};
export const constants = (() => {
  if ((window as any).cysyncEnv.VENDOR === 'odix') {
    return {
      linuxPermissionScript:
        'wget -q -O - https://raw.githubusercontent.com/Cypherock/cysync-scripts/main/configure-usb.sh | sudo bash',
      appDownloadLink: 'https://cypherock.com/go',
      walletConnectProjectId: '892cb46355562fd3e2d37d2361f44c1d',
      privacyPolicyLink: 'https://www.cypherock.com/privacy',
      termsOfUseLink: 'https://www.cypherock.com/terms',
      tutorialLink:
        'https://youtube.com/playlist?list=PL0db5IfQ4iyo7GxBtFVBxxvanAngjdjLn&feature=shared',
      privateSendLearnMoreLink: 'https://houdini.com/product/private-send',
      inheritance: {
        learnMore: 'https://www.cypherock.com/cypherock-cover',
        termsOfServiceLink: 'https://www.cypherock.com/cover-terms',
        privacyPolicyLink: 'https://www.cypherock.com/cover-privacy',
        silverPlanPurchaseTutorialLink: 'https://youtu.be/tcWUUG1WkdY',
        silverPlanPurchaseLink:
          'https://www.cypherock.com/product/cypherock-cover/',
        goldPlanPurchaseTutorialLink: 'https://youtu.be/8DU41tEHy4w',
        goldPlanPurchaseLink:
          'https://www.cypherock.com/product/cypherock-cover/',
        goldPlanMessageTutorialVideo: 'https://youtu.be/JK28Xy6dr44',
        estateRecoverySuccessVideo: 'https://youtu.be/_B5fyazyW88',
        maxUserDetailsInputLength: 50,
        cantonLink: 'https://odixpay.com/canton',
        billing: {
          pricePerYear: 14900,
          currency: 'USD',
          minYears: 1,
          maxYears: 5,
          defaultYears: 1,
          statusPollIntervalMs: 4000,
        },
      },
    }; // Fill with odix specific constants
  }
  return defaultConstants;
})();
