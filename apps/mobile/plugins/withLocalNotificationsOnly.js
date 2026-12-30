const { withEntitlementsPlist } = require('expo/config-plugins');

// expo-notifications always adds the Push Notifications entitlement. The app
// only posts local notifications, which need no entitlement, and the signing
// profiles do not carry the capability, so the build fails with it present.
// Listed before expo-notifications so that this mod runs after that one.
const withLocalNotificationsOnly = config =>
  withEntitlementsPlist(config, config => {
    delete config.modResults['aps-environment'];
    return config;
  });

module.exports = withLocalNotificationsOnly;
