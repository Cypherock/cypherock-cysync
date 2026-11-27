export default [
  {
    id: 'cardano-testnet',
    abbr: 'tADA',
    name: 'Cardano Testnet',
    isTest: true,
    // test ADA has no market value
    isZeroPriceCoin: true,
    isUnderDevelopment: true,
    coinGeckoId: 'cardano',
    coinIndex: '80000717', // SLIP-0044 index for Cardano (1815')
    feesUnit: 'tADA',
    color: '#0033AD',
    family: 'cardano',
    network: 'testnet',
    units: [
      {
        name: 'ada',
        abbr: 'tADA',
        magnitude: 6,
      },
      {
        name: 'lovelace',
        abbr: 'lovelace',
        magnitude: 0,
      },
    ],
  },
];
