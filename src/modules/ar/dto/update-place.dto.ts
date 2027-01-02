import { OmitType, PartialType } from '@nestjs/swagger';
import { CreatePlaceDto } from './create-place.dto';

/** Le code ne change jamais : les QR codes déjà collés doivent continuer de fonctionner. */
export class UpdatePlaceDto extends PartialType(OmitType(CreatePlaceDto, ['code'] as const), {
  skipNullProperties: false,
}) {}
