import { IsEnum, IsOptional, IsString } from 'class-validator';
import { DocumentCategory } from '@pro-tenant/db';

/** Filing a document correctly. The file itself never changes. */
export class UpdateDocumentDto {
  @IsOptional()
  @IsEnum(DocumentCategory)
  category?: DocumentCategory;

  @IsOptional()
  @IsString()
  apartmentId?: string;
}
