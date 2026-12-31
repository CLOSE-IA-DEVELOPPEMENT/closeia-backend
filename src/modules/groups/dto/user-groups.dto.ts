import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';

export class UserGroupsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  groupIds!: string[];

  /** École concernée, pour une personne qui travaille dans plusieurs. */
  @IsOptional()
  @IsUUID()
  schoolId?: string;
}
