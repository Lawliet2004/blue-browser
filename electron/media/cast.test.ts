import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CastService } from './cast';
import tls from 'node:tls';
import net from 'node:net';

vi.mock('node:tls', () => {
  const mockSocket = {
    write: vi.fn(),
    end: vi.fn(),
    destroy: vi.fn(),
    on: vi.fn(),
    setTimeout: vi.fn(),
  };
  return {
    connect: vi.fn((opts: any, callback: any) => {
      setTimeout(() => callback(), 0);
      return mockSocket;
    }),
    default: {
      connect: vi.fn((opts: any, callback: any) => {
        setTimeout(() => callback(), 0);
        return mockSocket;
      }),
    },
  };
});

vi.mock('node:net', () => {
  const mockSocketConstructor = vi.fn().mockImplementation(function (this: any) {
    let dataCallback: any;
    let endCallback: any;
    return {
      setTimeout: vi.fn(),
      connect: vi.fn((port, host, cb) => {
        setTimeout(() => cb(), 0);
      }),
      write: vi.fn(),
      on: vi.fn((event, cb) => {
        if (event === 'data') dataCallback = cb;
        if (event === 'end') endCallback = cb;
        // Trigger callbacks shortly after
        if (event === 'end') {
          setTimeout(() => {
            if (dataCallback) dataCallback(Buffer.from('HTTP/1.1 200 OK\r\n\r\n'));
            if (endCallback) endCallback();
          }, 10);
        }
      }),
      destroy: vi.fn(),
    };
  });
  return {
    Socket: mockSocketConstructor,
    default: {
      Socket: mockSocketConstructor,
    },
  };
});

describe('CastService', () => {
  let castService: CastService;

  beforeEach(() => {
    castService = new CastService();
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  it('routes DIAL launching correctly to HTTP POST', async () => {
    const dialDevice = {
      id: 'dial-1',
      name: 'Smart TV',
      host: '192.168.1.50',
      port: 8080,
      type: 'dial' as const,
    };

    const promise = castService.launchApp(dialDevice, 'YouTube');
    vi.runAllTimers();
    const result = await promise;

    expect(result).toBe(true);
    expect(net.Socket).toHaveBeenCalled();
  });

  it('routes Chromecast launching to TLS port 8009 with Protobuf messages', async () => {
    const chromecastDevice = {
      id: 'chromecast-1',
      name: 'Living Room TV',
      host: '192.168.1.100',
      port: 8009,
      type: 'chromecast' as const,
    };

    const promise = castService.launchApp(chromecastDevice, 'YouTube');
    
    // Fast forward the 2-second timeout
    vi.advanceTimersByTime(2000);
    const result = await promise;

    expect(result).toBe(true);
    expect(tls.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        host: '192.168.1.100',
        port: 8009,
        rejectUnauthorized: false,
      }),
      expect.any(Function)
    );
  });
});
