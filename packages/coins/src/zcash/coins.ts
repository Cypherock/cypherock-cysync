export default [
  {
    id: 'zcash',
    abbr: 'ZEC',
    name: 'Zcash',
    isTest: false,
    isUnderDevelopment: true,
    coinGeckoId: 'zcash',
    coinIndex: '80000085',
    feesUnit: 'ZEC',
    apiCoinType: 'zec',
    // shortcut: placeholder until the UI team provides the brand color.
    color: '#F4B728',
    family: 'zcash',
    network: 'mainnet',
    units: [
      {
        name: 'zcash',
        abbr: 'ZEC',
        magnitude: 8,
      },
      {
        name: 'zatoshi',
        abbr: 'zat',
        magnitude: 0,
      },
    ],
  },
];
