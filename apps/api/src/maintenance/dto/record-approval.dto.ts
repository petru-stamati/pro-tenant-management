import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RecordApprovalDto {
  /** How the Owner gave the go-ahead, e.g. "Phone call, 12 Nov". */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
