import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { BlobServiceClient } from '@azure/storage-blob';
import type { IBinaryData, INodeExecutionData, IWorkflowExecution } from '@n8n-rebuild/shared';
import {
  createBinaryData,
  createOffloadedBinaryReference,
  decodeBase64ToBuffer,
  isOffloadedBinary,
} from '@n8n-rebuild/shared';
import {
  binaryStorageConfig,
  isAzureBinaryStorageEnabled,
  isExternalBinaryStorageEnabled,
  isS3BinaryStorageEnabled,
} from './config.js';

let s3Client: S3Client | null = null;
let bucketReady = false;
let azureContainerReady = false;

function getS3Client(): S3Client {
  if (!s3Client) {
    const { endpoint, accessKey, secretKey, region } = binaryStorageConfig.s3;
    s3Client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
      },
    });
  }
  return s3Client;
}

function getAzureContainerClient() {
  const client = BlobServiceClient.fromConnectionString(
    binaryStorageConfig.azure.connectionString,
  );
  return client.getContainerClient(binaryStorageConfig.azure.container);
}

async function ensureBucket(): Promise<void> {
  if (bucketReady || !isS3BinaryStorageEnabled()) return;

  const client = getS3Client();
  const { bucket } = binaryStorageConfig.s3;

  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  }

  bucketReady = true;
}

async function ensureAzureContainer(): Promise<void> {
  if (azureContainerReady || !isAzureBinaryStorageEnabled()) return;
  const container = getAzureContainerClient();
  await container.createIfNotExists();
  azureContainerReady = true;
}

function shouldOffload(fileSize: number): boolean {
  if (!isExternalBinaryStorageEnabled()) return false;
  return fileSize >= binaryStorageConfig.thresholdBytes;
}

async function uploadObject(key: string, body: Buffer, mimeType?: string): Promise<'s3' | 'azure'> {
  if (isAzureBinaryStorageEnabled()) {
    await ensureAzureContainer();
    const blockBlob = getAzureContainerClient().getBlockBlobClient(key);
    await blockBlob.uploadData(body, {
      blobHTTPHeaders: { blobContentType: mimeType ?? 'application/octet-stream' },
    });
    return 'azure';
  }

  await ensureBucket();
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: binaryStorageConfig.s3.bucket,
      Key: key,
      Body: body,
      ContentType: mimeType ?? 'application/octet-stream',
    }),
  );
  return 's3';
}

async function downloadObject(key: string, storage: 's3' | 'azure'): Promise<Buffer> {
  if (storage === 'azure') {
    await ensureAzureContainer();
    const blockBlob = getAzureContainerClient().getBlockBlobClient(key);
    return Buffer.from(await blockBlob.downloadToBuffer());
  }

  await ensureBucket();
  const response = await getS3Client().send(
    new GetObjectCommand({
      Bucket: binaryStorageConfig.s3.bucket,
      Key: key,
    }),
  );

  if (!response.Body) {
    throw new Error(`S3 object empty: ${key}`);
  }

  const bytes = await response.Body.transformToByteArray();
  return Buffer.from(bytes);
}

export async function offloadBinary(
  binary: IBinaryData,
  objectKey: string,
): Promise<IBinaryData> {
  const fileSize = binary.fileSize ?? decodeBase64ToBuffer(binary.data).byteLength;
  if (!shouldOffload(fileSize) || isOffloadedBinary(binary)) {
    return binary;
  }

  const buffer = decodeBase64ToBuffer(binary.data);
  const storage = await uploadObject(objectKey, buffer, binary.mimeType);
  return createOffloadedBinaryReference({ ...binary, fileSize }, objectKey, storage);
}

export async function hydrateBinary(binary: IBinaryData): Promise<IBinaryData> {
  if (!isOffloadedBinary(binary) || !binary.storageKey || !binary.storage) {
    return binary;
  }

  const storage = binary.storage === 'azure' ? 'azure' : 's3';
  const buffer = await downloadObject(binary.storageKey, storage);
  return createBinaryData(buffer, {
    mimeType: binary.mimeType,
    fileName: binary.fileName,
    encoding: 'buffer',
  });
}

async function offloadItemBinaries(
  item: INodeExecutionData,
  keyPrefix: string,
): Promise<INodeExecutionData> {
  if (!item.binary) return item;

  const binaryEntries = await Promise.all(
    Object.entries(item.binary).map(async ([propertyName, binary]) => {
      const objectKey = `${keyPrefix}/${propertyName}`;
      return [propertyName, await offloadBinary(binary, objectKey)] as const;
    }),
  );

  return {
    json: item.json,
    binary: Object.fromEntries(binaryEntries),
  };
}

export async function offloadExecutionBinaries(
  execution: IWorkflowExecution,
): Promise<IWorkflowExecution> {
  if (!isExternalBinaryStorageEnabled()) {
    return execution;
  }

  const results = await Promise.all(
    execution.results.map(async (result) => {
      const baseKey = `executions/${execution.id}/${result.nodeId}`;

      const input = await Promise.all(
        result.input.map((item, index) =>
          offloadItemBinaries(item, `${baseKey}/input/${index}`),
        ),
      );

      const output = await Promise.all(
        result.output.map((item, index) =>
          offloadItemBinaries(item, `${baseKey}/output/${index}`),
        ),
      );

      return { ...result, input, output };
    }),
  );

  return { ...execution, results };
}
