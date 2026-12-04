// set to 'testnet' for development, the X1 firmware and the sdk app must be
// built for the same network
const network = 'mainnet' as 'mainnet' | 'testnet';
const isTestnet = network === 'testnet';

const abbr = isTestnet ? 'tADA' : 'ADA';

export default [
  {
    id: 'cardano',
    abbr,
    name: isTestnet ? 'Cardano Testnet' : 'Cardano',
    isTest: isTestnet,
    // test ADA has no market value
    isZeroPriceCoin: isTestnet,
    isUnderDevelopment: true,
    coinGeckoId: 'cardano',
    coinIndex: '80000717', // SLIP-0044 index for Cardano (1815')
    feesUnit: abbr,
    color: '#0033AD',
    family: 'cardano',
    network,
    units: [
      {
        name: 'ada',
        abbr,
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
