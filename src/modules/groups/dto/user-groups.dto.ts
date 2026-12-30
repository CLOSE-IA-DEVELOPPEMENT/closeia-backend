import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';

export class UserGroupsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  groupIds!: string[];
}
