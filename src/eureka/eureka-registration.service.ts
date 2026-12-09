import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const HEARTBEAT_INTERVAL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 3_000;
const APPLICATION_NAME = 'CLOSEIA-BACKEND';

@Injectable()
export class EurekaRegistrationService implements OnApplicationShutdown {
  private readonly logger = new Logger(EurekaRegistrationService.name);
  private readonly appsUrl: string;
  private readonly instanceId: string;
  private readonly instanceHost: string;
  private readonly port: number;
  private heartbeatTimer?: NodeJS.Timeout;
  private registered = false;
  private shuttingDown = false;
  private registrationInFlight?: Promise<void>;

  constructor(config: ConfigService) {
    const eurekaUrl = config.get<string>(
      'EUREKA_URL',
      'http://localhost:8761/eureka',
    );
    this.appsUrl = `${new URL(eurekaUrl).toString().replace(/\/+$/, '')}/apps/${APPLICATION_NAME}`;
    this.instanceHost = config.get<string>('EUREKA_INSTANCE_HOST', 'localhost');
    this.port = config.get<number>('PORT', 3000);
    this.instanceId = `${this.instanceHost}:${APPLICATION_NAME}:${this.port}`;
  }

  start(): void {
    if (this.heartbeatTimer || this.shuttingDown) {
      return;
    }

    void this.register();
    this.heartbeatTimer = setInterval(() => {
      if (this.registered) {
        void this.heartbeat();
      } else {
        void this.register();
      }
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref();
  }

  async onApplicationShutdown(): Promise<void> {
    this.shuttingDown = true;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }
    await this.registrationInFlight;
    if (!this.registered) {
      return;
    }

    try {
      const response = await fetch(this.instanceUrl, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok && response.status !== 404) {
        this.logger.warn(
          `Eureka deregistration failed with HTTP ${response.status}.`,
        );
        return;
      }
      this.registered = false;
      this.logger.log('Backend deregistered from Eureka.');
    } catch (error) {
      this.logger.warn(
        `Eureka deregistration failed: ${this.errorMessage(error)}`,
      );
    }
  }

  private get instanceUrl(): string {
    return `${this.appsUrl}/${encodeURIComponent(this.instanceId)}`;
  }

  private async register(): Promise<void> {
    if (this.shuttingDown) {
      return;
    }
    if (this.registrationInFlight) {
      return this.registrationInFlight;
    }

    this.registrationInFlight = this.registerInstance();
    try {
      await this.registrationInFlight;
    } finally {
      this.registrationInFlight = undefined;
    }
  }

  private async registerInstance(): Promise<void> {
    try {
      const response = await fetch(this.appsUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ instance: this.instance }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(
          `Eureka registration failed with HTTP ${response.status}; will retry.`,
        );
        return;
      }

      this.registered = true;
      this.logger.log('Backend registered with Eureka.');
    } catch (error) {
      this.logger.warn(
        `Eureka registration failed: ${this.errorMessage(error)}; will retry.`,
      );
    }
  }

  private async heartbeat(): Promise<void> {
    if (this.shuttingDown) {
      return;
    }
    try {
      const response = await fetch(this.instanceUrl, {
        method: 'PUT',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === 404) {
        this.registered = false;
        await this.register();
        return;
      }
      if (!response.ok) {
        this.logger.warn(
          `Eureka heartbeat failed with HTTP ${response.status}; will retry.`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Eureka heartbeat failed: ${this.errorMessage(error)}; will retry.`,
      );
    }
  }

  private get instance() {
    const baseUrl = `http://${this.instanceHost}:${this.port}`;
    return {
      instanceId: this.instanceId,
      hostName: this.instanceHost,
      app: APPLICATION_NAME,
      ipAddr: this.instanceHost,
      status: 'UP',
      port: { $: this.port, '@enabled': true },
      securePort: { $: 443, '@enabled': false },
      countryId: 1,
      dataCenterInfo: {
        '@class': 'com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo',
        name: 'MyOwn',
      },
      leaseInfo: {
        renewalIntervalInSecs: HEARTBEAT_INTERVAL_MS / 1000,
        durationInSecs: 90,
      },
      homePageUrl: `${baseUrl}/`,
      statusPageUrl: `${baseUrl}/api/health`,
      healthCheckUrl: `${baseUrl}/api/health`,
      vipAddress: APPLICATION_NAME.toLowerCase(),
      secureVipAddress: APPLICATION_NAME.toLowerCase(),
    };
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
