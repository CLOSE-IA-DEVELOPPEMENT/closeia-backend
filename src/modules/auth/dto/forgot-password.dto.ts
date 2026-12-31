import { IsEmail, MaxLength } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'L’adresse e-mail est invalide.' })
  @MaxLength(254)
  email!: string;
}
