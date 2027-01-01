import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class PushTokenDto {
  @IsString()
  @MaxLength(200)
  @Matches(/^(Expo|Exponent)PushToken\[[^\]]+\]$/, { message: 'Jeton de notification invalide.' })
  token!: string;

  @IsOptional()
  @IsIn(['android', 'ios'])
  platform?: 'android' | 'ios';
}
