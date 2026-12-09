import { ConfigService } from '@nestjs/config';
import { EurekaRegistrationService } from './eureka-registration.service';

describe('EurekaRegistrationService', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
  });

  afterEach(() => {
    jest.useRealTimers();
    fetchSpy.mockRestore();
  });

  it('registers the backend with the configured host and port', async () => {
    const service = new EurekaRegistrationService(
      new ConfigService({
        EUREKA_URL: 'http://localhost:8761/eureka/',
        EUREKA_INSTANCE_HOST: '127.0.0.1',
        PORT: 3010,
      }),
    );

    service.start();
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:8761/eureka/apps/CLOSEIA-BACKEND',
      expect.objectContaining({ method: 'POST' }),
    );
    const request = fetchSpy.mock.calls[0][1] as RequestInit;
    const { instance } = JSON.parse(request.body as string) as {
      instance: { app: string; hostName: string; port: { $: number } };
    };
    expect(instance).toMatchObject({
      app: 'CLOSEIA-BACKEND',
      hostName: '127.0.0.1',
      port: { $: 3010 },
    });

    await service.onApplicationShutdown();
  });

  it('re-registers the backend when Eureka no longer has its instance', async () => {
    jest.useFakeTimers();
    fetchSpy
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    const service = new EurekaRegistrationService(
      new ConfigService({
        EUREKA_URL: 'http://localhost:8761/eureka',
        PORT: 3000,
      }),
    );

    service.start();
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(30_000);

    expect(fetchSpy.mock.calls.map(([, request]) => request?.method)).toEqual([
      'POST',
      'PUT',
      'POST',
    ]);

    await service.onApplicationShutdown();
    expect(fetchSpy.mock.calls[3][1]?.method).toBe('DELETE');
  });
});
