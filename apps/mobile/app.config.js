const { expo } = require('./app.json');

module.exports = {
  expo: {
    ...expo,
    plugins: [[
      'expo-build-properties',
      { android: { usesCleartextTraffic: process.env.EXPO_DEV_ALLOW_CLEARTEXT === '1' } },
    ]],
  },
};
