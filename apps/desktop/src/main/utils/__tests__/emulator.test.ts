import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from '@jest/globals';

const mockApp = { isPackaged: false };
const mockConfig = { BUILD_VERSION: 'DEVELOPMENT' };
const mockList = jest.fn<(address: unknown) => Promise<unknown[]>>();
let mockConnected: any;

jest.mock('electron', () => ({ app: mockApp }));
jest.mock('@cypherock/cysync-utils', () => ({
  createLoggerWithPrefix: () => ({ info: jest.fn(), error: jest.fn() }),
}));
jest.mock('@cypherock/sdk-hw-tcp', () => ({
  TCP_CONNECTION_TYPE: 'tcp',
  DeviceConnection: { list: (address: unknown) => mockList(address) },
}));
jest.mock('../config', () => ({ config: mockConfig }));
jest.mock('../logger', () => ({ logger: {} }));
jest.mock('../device', () => ({
  getConnectedDevice: () => mockConnected,
  removeConnectedDevice: () => {
    mockConnected = undefined;
  },
}));

// Needs to be after the variables used by the mocks
// eslint-disable-next-line import/first
import {
  getEmulatorDevices,
  startEmulatorListener,
  stopEmulatorListener,
} from '../emulator';

const device = { type: 'tcp', path: 'tcp://127.0.0.1:7703' };

const advance = async (ms: number) => {
  for (let i = 0; i < ms; i += 100) {
    jest.advanceTimersByTime(100);
    for (let j = 0; j < 10; j += 1) await Promise.resolve();
  }
};

describe('Emulator', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(Date.now() + 60_000);
    process.env.CYSYNC_DEVICE_TCP = '127.0.0.1:7703';
    mockApp.isPackaged = false;
    mockConfig.BUILD_VERSION = 'DEVELOPMENT';
    mockConnected = undefined;
    mockList.mockReset();
    mockList.mockResolvedValue([device]);
  });

  afterEach(() => {
    stopEmulatorListener();
    delete process.env.CYSYNC_DEVICE_TCP;
    jest.useRealTimers();
  });

  test('lists the emulator at the given address', async () => {
    expect(await getEmulatorDevices()).toEqual([device]);
    expect(mockList).toHaveBeenCalledWith({ host: '127.0.0.1', port: 7703 });
  });

  test('is disabled when not configured, in packaged apps and in CI builds', async () => {
    const onChange = jest.fn();

    mockApp.isPackaged = true;
    expect(await getEmulatorDevices()).toEqual([]);
    startEmulatorListener(onChange);

    mockApp.isPackaged = false;
    mockConfig.BUILD_VERSION = 'cb005e9';
    expect(await getEmulatorDevices()).toEqual([]);
    startEmulatorListener(onChange);

    mockConfig.BUILD_VERSION = 'DEVELOPMENT';
    delete process.env.CYSYNC_DEVICE_TCP;
    expect(await getEmulatorDevices()).toEqual([]);
    startEmulatorListener(onChange);

    await advance(3000);
    expect(mockList).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  test.each([
    '192.168.1.5:7703',
    '127.0.0.1',
    '127.0.0.1:99999',
    'example.com',
  ])('rejects %s', async address => {
    process.env.CYSYNC_DEVICE_TCP = address;
    await expect(getEmulatorDevices()).rejects.toThrow('CYSYNC_DEVICE_TCP');
  });

  test('reports when the emulator starts and stops', async () => {
    const onChange = jest.fn();
    mockList.mockResolvedValue([]);
    startEmulatorListener(onChange);
    await advance(2000);
    expect(onChange).not.toHaveBeenCalled();

    mockList.mockResolvedValue([device]);
    await advance(3000);
    expect(onChange).toHaveBeenCalledTimes(1);

    mockList.mockResolvedValue([]);
    await advance(2000);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  test('a restart is seen as unplugged and then plugged in', async () => {
    let isConnected = true;
    mockConnected = {
      device,
      connection: { isConnected: async () => isConnected },
    };

    const seen: number[] = [];
    // The renderer looks for devices 500ms after a change
    startEmulatorListener(() => {
      setTimeout(
        async () => seen.push((await getEmulatorDevices()).length),
        500,
      );
    });
    await advance(2000);
    expect(seen).toEqual([1]);

    // The emulator is available again by the time the closed socket is noticed
    isConnected = false;
    await advance(5000);
    expect(seen).toEqual([1, 0, 1]);
    expect(mockConnected).toBeUndefined();
  });

  test('stops looking once the listener is removed', async () => {
    startEmulatorListener(jest.fn());
    await advance(1000);
    stopEmulatorListener();
    mockList.mockClear();
    await advance(3000);
    expect(mockList).not.toHaveBeenCalled();
  });
});
