import { createServer, type AddressInfo, type Server } from 'node:net';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AntivirusService } from './antivirus.service';

/** Faux clamd : lit le protocole INSTREAM en entier, puis répond. */
function fakeClamd(reply: (content: Buffer) => string): Promise<Server> {
  const server = createServer((socket) => {
    let received = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      received = Buffer.concat([received, chunk]);
      let offset = 'zINSTREAM\0'.length;
      const parts: Buffer[] = [];
      while (received.length >= offset + 4) {
        const size = received.readUInt32BE(offset);
        if (size === 0) return void socket.end(`${reply(Buffer.concat(parts))}\0`);
        if (received.length < offset + 4 + size) return;
        parts.push(received.subarray(offset + 4, offset + 4 + size));
        offset += 4 + size;
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const service = (port?: number) =>
  new AntivirusService({
    get: (key: string) =>
      port === undefined ? undefined : key === 'CLAMAV_HOST' ? '127.0.0.1' : port,
  } as unknown as ConfigService);

describe('AntivirusService', () => {
  let server: Server | undefined;
  afterEach(() => server?.close());
  const start = async (reply: (content: Buffer) => string) => {
    server = await fakeClamd(reply);
    return (server.address() as AddressInfo).port;
  };

  it('sends the whole file and accepts it when clean', async () => {
    const file = Buffer.alloc(3 * 1024 * 1024, 7);
    let seen = 0;
    const port = await start((content) => {
      seen = content.length;
      return 'stream: OK';
    });
    await service(port).assertClean(file);
    expect(seen).toBe(file.length);
  });

  it('refuses an infected file', async () => {
    const port = await start(() => 'stream: Eicar-Test-Signature FOUND');
    await expect(service(port).assertClean(Buffer.from('x'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('refuses the file when the scan did not happen', async () => {
    const port = await start(() => 'INSTREAM size limit exceeded. ERROR');
    await expect(service(port).assertClean(Buffer.from('x'))).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    server?.close();
    await expect(service(1).assertClean(Buffer.from('x'))).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('does nothing when no antivirus is configured', async () => {
    await expect(service().assertClean(Buffer.from('x'))).resolves.toBeUndefined();
  });
});
