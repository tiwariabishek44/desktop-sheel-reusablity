import {
  DeleteObjectCommand,
  GetBucketLocationCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export function createR2Client({ accountId, accessKeyId, secretAccessKey }) {
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

export async function getR2Object(client, bucket, objectKey) {
  let response;
  try {
    response = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
    );
  } catch (cause) {
    throw operationError("R2 object read failed", cause);
  }
  if (!response.Body)
    throw new Error("R2 object read failed because no response body was returned.");
  return Buffer.from(await response.Body.transformToByteArray());
}

export async function putR2Object(
  client,
  bucket,
  objectKey,
  bytes,
  contentType,
) {
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: bytes,
        ContentType: contentType,
      }),
    );
  } catch (cause) {
    throw operationError("R2 object upload failed", cause);
  }
}

export async function verifyR2CredentialSeparation({
  sourceClient,
  destinationClient,
  sourceBucket,
  destinationBucket,
  probeId,
}) {
  if (!sourceBucket || !destinationBucket || sourceBucket === destinationBucket)
    throw new Error("R2 source and destination buckets must be distinct.");

  await requireBucketAccess(
    sourceClient,
    sourceBucket,
    "Source R2 credential cannot read its approved bucket.",
  );
  await requireBucketAccess(
    destinationClient,
    destinationBucket,
    "Destination R2 credential cannot access its approved bucket.",
  );
  await requireDeniedBucketAccess(
    destinationClient,
    sourceBucket,
    "Destination R2 credential unexpectedly has access to the live source bucket.",
  );

  const sourceProbeKey = `_backup-access-checks/source-must-deny-write-${probeId}`;
  let sourceWriteAllowed = false;
  try {
    await sourceClient.send(
      new PutObjectCommand({
        Bucket: sourceBucket,
        Key: sourceProbeKey,
        Body: new Uint8Array(),
        ContentType: "application/octet-stream",
      }),
    );
    sourceWriteAllowed = true;
  } catch (cause) {
    if (!isAccessDenied(cause)) {
      const cleaned = await deleteProbe(
        sourceClient,
        sourceBucket,
        sourceProbeKey,
      );
      throw operationError(
        cleaned
          ? "Source R2 write-denial check failed after probe cleanup"
          : "Source R2 write-denial check failed and probe cleanup is uncertain",
        cause,
      );
    }
  }
  if (sourceWriteAllowed) {
    const cleaned = await deleteProbe(sourceClient, sourceBucket, sourceProbeKey);
    throw new Error(
      cleaned
        ? "Source R2 credential unexpectedly allowed a write; the probe was removed."
        : "Source R2 credential unexpectedly allowed a write and probe cleanup failed.",
    );
  }

  await verifyR2DestinationReadWrite({
    destinationClient,
    destinationBucket,
    probeId,
    skipBucketCheck: true,
  });
}

export async function verifyR2DestinationAccess({
  destinationClient,
  destinationBucket,
  probeId,
}) {
  if (!destinationBucket)
    throw new Error("R2 destination bucket is required.");
  await verifyR2DestinationReadWrite({
    destinationClient,
    destinationBucket,
    probeId,
    skipBucketCheck: false,
  });
}

async function verifyR2DestinationReadWrite({
  destinationClient,
  destinationBucket,
  probeId,
  skipBucketCheck,
}) {
  if (!skipBucketCheck)
    await requireBucketAccess(
      destinationClient,
      destinationBucket,
      "Destination R2 credential cannot access its approved bucket.",
    );
  const destinationProbeKey = `_backup-access-checks/destination-read-write-${probeId}`;
  const probeBody = Buffer.from(`backup-access-check:${probeId}`);
  let destinationProbeAttempted = false;
  let destinationProbeWritten = false;
  try {
    destinationProbeAttempted = true;
    await putR2Object(
      destinationClient,
      destinationBucket,
      destinationProbeKey,
      probeBody,
      "application/octet-stream",
    );
    destinationProbeWritten = true;
    const readBack = await getR2Object(
      destinationClient,
      destinationBucket,
      destinationProbeKey,
    );
    if (!readBack.equals(probeBody))
      throw new Error("Destination R2 credential probe read-back did not match.");
  } finally {
    if (
      destinationProbeAttempted &&
      !(await deleteProbe(
        destinationClient,
        destinationBucket,
        destinationProbeKey,
      )) &&
      destinationProbeWritten
    )
      throw new Error("Destination R2 credential probe cleanup failed.");
  }
}

async function requireBucketAccess(client, bucket, message) {
  try {
    await client.send(new GetBucketLocationCommand({ Bucket: bucket }));
  } catch (cause) {
    throw operationError(message, cause);
  }
}

async function requireDeniedBucketAccess(client, bucket, message) {
  try {
    await client.send(new GetBucketLocationCommand({ Bucket: bucket }));
  } catch (cause) {
    if (isAccessDenied(cause)) return;
    throw operationError("R2 cross-bucket denial check failed", cause);
  }
  throw new Error(message);
}

async function deleteProbe(client, bucket, objectKey) {
  try {
    await client.send(
      new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }),
    );
    return true;
  } catch {
    return false;
  }
}

function isAccessDenied(cause) {
  return (
    cause?.$metadata?.httpStatusCode === 401 ||
    cause?.$metadata?.httpStatusCode === 403 ||
    cause?.name === "AccessDenied" ||
    cause?.Code === "AccessDenied"
  );
}

function operationError(message, cause) {
  const status = cause?.$metadata?.httpStatusCode;
  return new Error(status ? `${message} (${status}).` : `${message}.`);
}
