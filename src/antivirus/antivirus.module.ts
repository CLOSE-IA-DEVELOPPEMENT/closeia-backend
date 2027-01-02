import { Global, Module } from '@nestjs/common';
import { AntivirusInterceptor } from './antivirus.interceptor';
import { AntivirusService } from './antivirus.service';

/** Global : tout module qui reçoit des fichiers peut les faire analyser. */
@Global()
@Module({
  providers: [AntivirusService, AntivirusInterceptor],
  exports: [AntivirusService, AntivirusInterceptor],
})
export class AntivirusModule {}
