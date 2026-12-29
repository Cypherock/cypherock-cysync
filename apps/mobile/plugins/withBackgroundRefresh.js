const { withInfoPlist } = require('expo/config-plugins');

// expo-background-task asks iOS only for a processing task, which iOS runs
// rarely (in practice overnight, on the charger). Our patch to it also asks
// for an app refresh under this identifier; iOS accepts the request only
// when Info.plist lists the identifier and the "fetch" background mode.
const REFRESH_IDENTIFIER = 'com.expo.modules.backgroundtask.refresh';

const withBackgroundRefresh = config =>
  withInfoPlist(config, config => {
    const plist = config.modResults;
    const modes = Array.isArray(plist.UIBackgroundModes)
      ? plist.UIBackgroundModes
      : [];
    if (!modes.includes('fetch')) modes.push('fetch');
    plist.UIBackgroundModes = modes;

    const identifiers = Array.isArray(plist.BGTaskSchedulerPermittedIdentifiers)
      ? plist.BGTaskSchedulerPermittedIdentifiers
      : [];
    if (!identifiers.includes(REFRESH_IDENTIFIER)) {
      identifiers.push(REFRESH_IDENTIFIER);
    }
    plist.BGTaskSchedulerPermittedIdentifiers = identifiers;
    return config;
  });

module.exports = withBackgroundRefresh;
