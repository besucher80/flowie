export type BinaryStorageKind = 'inline' | 's3' | 'azure';

export interface IBinaryData {
  /** Base64-encoded file content (empty when stored externally) */
  data: string;
  mimeType?: string;
  fileName?: string;
  fileExtension?: string;
  fileSize?: number;
  storage?: BinaryStorageKind;
  /** Object key / blob name when storage is s3 or azure */
  storageKey?: string;
}

export type IBinaryKeyData = Record<string, IBinaryData>;
