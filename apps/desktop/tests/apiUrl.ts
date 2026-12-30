import { describe, expect, test } from '@jest/globals';

import { resolveApiUrl } from '../src/main/utils/apiUrl';

const builtIn = 'https://api.cypherock.com';

describe('resolveApiUrl', () => {
  test('ignores the environment in packaged production builds', () => {
    expect(
      resolveApiUrl({
        builtIn,
        external: 'https://evil.example.com',
        isPackaged: true,
        buildType: 'production',
      }),
    ).toEqual(builtIn);
  });

  test('allows an https override in packaged debug builds', () => {
    const params = { builtIn, isPackaged: true, buildType: 'debug' };

    expect(
      resolveApiUrl({ ...params, external: 'https://dev-api.cypherock.com' }),
    ).toEqual('https://dev-api.cypherock.com');
    expect(
      resolveApiUrl({ ...params, external: 'http://localhost:2000' }),
    ).toEqual(builtIn);
    expect(resolveApiUrl({ ...params, external: 'not a url' })).toEqual(
      builtIn,
    );
  });

  test('allows http only when running from source', () => {
    expect(
      resolveApiUrl({
        builtIn,
        external: 'http://localhost:2000',
        isPackaged: false,
        buildType: 'debug',
      }),
    ).toEqual('http://localhost:2000');
  });

  test('refuses a packaged build whose own address is not https', () => {
    expect(() =>
      resolveApiUrl({
        builtIn: 'http://api.cypherock.com',
        isPackaged: true,
        buildType: 'production',
      }),
    ).toThrow();
  });
});
