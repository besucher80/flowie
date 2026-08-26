import { Buffer } from 'node:buffer';
import type { IBinaryData, IBinaryKeyData } from '../types/binary.js';
import type { INodeExecutionData } from '../types/workflow.js';

export function encodeBufferToBase64(buffer: Buffer): string {
  return buffer.toString('base64');
}

export function decodeBase64ToBuffer(data: string): Buffer {
  return Buffer.from(data, 'base64');
}

export function getFileExtension(fileName?: string): string | undefined {
  if (!fileName) return undefined;
  const index = fileName.lastIndexOf('.');
  if (index <= 0 || index === fileName.length - 1) return undefined;
  return fileName.slice(index + 1);
}

export function createBinaryData(
  content: Buffer | string,
  options: {
    mimeType?: string;
    fileName?: string;
    encoding?: 'buffer' | 'base64' | 'text';
  } = {},
): IBinaryData {
  const encoding = options.encoding ?? (typeof content === 'string' ? 'text' : 'buffer');
  let data: string;
  let fileSize: number;

  if (encoding === 'base64') {
    data = content as string;
    fileSize = decodeBase64ToBuffer(data).byteLength;
  } else if (encoding === 'text') {
    const buffer = Buffer.from(content as string, 'utf8');
    data = encodeBufferToBase64(buffer);
    fileSize = buffer.byteLength;
  } else {
    const buffer = content as Buffer;
    data = encodeBufferToBase64(buffer);
    fileSize = buffer.byteLength;
  }

  return {
    data,
    mimeType: options.mimeType,
    fileName: options.fileName,
    fileExtension: getFileExtension(options.fileName),
    fileSize,
  };
}

export function getBinaryMetadata(binary: IBinaryData): Record<string, unknown> {
  return {
    mimeType: binary.mimeType,
    fileName: binary.fileName,
    fileExtension: binary.fileExtension,
    fileSize: binary.fileSize,
  };
}

export function copyItem(item: INodeExecutionData): INodeExecutionData {
  return {
    json: { ...item.json },
    ...(item.binary ? { binary: { ...item.binary } } : {}),
  };
}

export function mergeItemJson(
  item: INodeExecutionData,
  json: Record<string, unknown>,
): INodeExecutionData {
  return {
    json: { ...item.json, ...json },
    ...(item.binary ? { binary: item.binary } : {}),
  };
}

export function setItemBinary(
  item: INodeExecutionData,
  propertyName: string,
  binary: IBinaryData,
): INodeExecutionData {
  return {
    json: { ...item.json },
    binary: {
      ...(item.binary ?? {}),
      [propertyName]: binary,
    },
  };
}

export function isOffloadedBinary(binary: IBinaryData): boolean {
  return (
    (binary.storage === 's3' || binary.storage === 'azure') && Boolean(binary.storageKey)
  );
}

export function createOffloadedBinaryReference(
  source: IBinaryData,
  storageKey: string,
  storage: 's3' | 'azure' = 's3',
): IBinaryData {
  return {
    data: '',
    mimeType: source.mimeType,
    fileName: source.fileName,
    fileExtension: source.fileExtension,
    fileSize: source.fileSize,
    storage,
    storageKey,
  };
}

export function summarizeBinaryForDisplay(
  binary: IBinaryKeyData,
  maxDataPreview = 32,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(binary).map(([key, value]) => [
      key,
      {
        mimeType: value.mimeType,
        fileName: value.fileName,
        fileExtension: value.fileExtension,
        fileSize: value.fileSize,
        storage: value.storage ?? 'inline',
        storageKey: value.storageKey,
        dataPreview: isOffloadedBinary(value)
          ? `[stored in s3: ${value.storageKey}]`
          : value.data.length > maxDataPreview
            ? `${value.data.slice(0, maxDataPreview)}… (${value.data.length} chars base64)`
            : value.data,
      },
    ]),
  );
}

export function summarizeItemForDisplay(item: INodeExecutionData): Record<string, unknown> {
  return {
    json: item.json,
    ...(item.binary ? { binary: summarizeBinaryForDisplay(item.binary) } : {}),
  };
}
