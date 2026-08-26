export type BinaryStorageMode = 'inline' | 's3' | 'azure';

export interface BinaryStorageConfig {
  mode: BinaryStorageMode;
  thresholdBytes: number;
  s3: {
    endpoint: string;
    bucket: string;
    accessKey: string;
    secretKey: string;
    region: string;
  };
  azure: {
    connectionString: string;
    container: string;
  };
}

function resolveMode(): BinaryStorageMode {
  const value = process.env.BINARY_STORAGE_MODE ?? 'inline';
  if (value === 's3' || value === 'azure') return value;
  return 'inline';
}

export const binaryStorageConfig: BinaryStorageConfig = {
  mode: resolveMode(),
  thresholdBytes: Number(process.env.BINARY_OFFLOAD_THRESHOLD_BYTES ?? 1_048_576),
  s3: {
    endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
    bucket: process.env.S3_BUCKET ?? 'n8n-rebuild-binaries',
    accessKey: process.env.S3_ACCESS_KEY ?? 'minioadmin',
    secretKey: process.env.S3_SECRET_KEY ?? 'minioadmin',
    region: process.env.S3_REGION ?? 'us-east-1',
  },
  azure: {
    connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING ?? '',
    container: process.env.AZURE_STORAGE_CONTAINER ?? 'n8n-rebuild-binaries',
  },
};

export function isS3BinaryStorageEnabled(): boolean {
  return (
    binaryStorageConfig.mode === 's3' &&
    Boolean(binaryStorageConfig.s3.accessKey) &&
    Boolean(binaryStorageConfig.s3.secretKey)
  );
}

export function isAzureBinaryStorageEnabled(): boolean {
  return (
    binaryStorageConfig.mode === 'azure' &&
    Boolean(binaryStorageConfig.azure.connectionString)
  );
}

export function isExternalBinaryStorageEnabled(): boolean {
  return isS3BinaryStorageEnabled() || isAzureBinaryStorageEnabled();
}

export function getBinaryStorageStatus() {
  return {
    mode: binaryStorageConfig.mode,
    s3Configured: isS3BinaryStorageEnabled(),
    azureConfigured: isAzureBinaryStorageEnabled(),
    thresholdBytes: binaryStorageConfig.thresholdBytes,
    bucket: binaryStorageConfig.s3.bucket,
    container: binaryStorageConfig.azure.container,
  };
}
