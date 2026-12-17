import {
  DeleteObjectCommand,
  GetBucketLocationCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { describe, expect, it, vi } from "vitest";
import {
  getR2Object,
  putR2Object,
  verifyR2CredentialSeparation,
  verifyR2DestinationAccess,
} from "../../operations/lib/backup-r2.mjs";

function accessDenied() {
  return Object.assign(new Error("sensitive provider message"), {
    name: "AccessDenied",
    $metadata: { httpStatusCode: 403 },
  });
}

describe("backup R2 boundary", () => {
  it("reads an object as bytes without exposing provider error details", async () => {
    const bytes = Buffer.from("encrypted-backup");
    const client = {
      send: vi.fn(async (command) => {
        expect(command).toBeInstanceOf(GetObjectCommand);
        expect(command.input).toMatchObject({
          Bucket: "destination",
          Key: "backup.aesgcm",
        });
        return {
          Body: { transformToByteArray: async () => bytes },
        };
      }),
    };

    await expect(
      getR2Object(client, "destination", "backup.aesgcm"),
    ).resolves.toEqual(bytes);

    client.send.mockRejectedValueOnce(
      Object.assign(new Error("provider included a secret"), {
        $metadata: { httpStatusCode: 500 },
      }),
    );
    await expect(
      getR2Object(client, "destination", "backup.aesgcm"),
    ).rejects.toThrow("R2 object read failed (500).");
  });

  it("writes only through the supplied destination client", async () => {
    const client = { send: vi.fn(async () => ({})) };
    const body = Buffer.from("ciphertext");

    await putR2Object(
      client,
      "destination",
      "tenant/backup.aesgcm",
      body,
      "application/octet-stream",
    );

    expect(client.send).toHaveBeenCalledOnce();
    const [command] = client.send.mock.calls[0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: "destination",
      Key: "tenant/backup.aesgcm",
      Body: body,
      ContentType: "application/octet-stream",
    });
  });

  it("proves source-read/destination-read-write separation and cleans the destination probe", async () => {
    const destinationObjects = new Map();
    const sourceClient = {
      send: vi.fn(async (command) => {
        if (command instanceof GetBucketLocationCommand) return {};
        if (command instanceof PutObjectCommand) throw accessDenied();
        throw new Error("unexpected source command");
      }),
    };
    const destinationClient = {
      send: vi.fn(async (command) => {
        if (command instanceof GetBucketLocationCommand) {
          if (command.input.Bucket === "source") throw accessDenied();
          return {};
        }
        if (command instanceof PutObjectCommand) {
          destinationObjects.set(command.input.Key, Buffer.from(command.input.Body));
          return {};
        }
        if (command instanceof GetObjectCommand) {
          const value = destinationObjects.get(command.input.Key);
          return { Body: { transformToByteArray: async () => value } };
        }
        if (command instanceof DeleteObjectCommand) {
          destinationObjects.delete(command.input.Key);
          return {};
        }
        throw new Error("unexpected destination command");
      }),
    };

    await verifyR2CredentialSeparation({
      sourceClient,
      destinationClient,
      sourceBucket: "source",
      destinationBucket: "destination",
      probeId: "probe-id",
    });

    expect(destinationObjects.size).toBe(0);
    expect(sourceClient.send).toHaveBeenCalledWith(
      expect.any(PutObjectCommand),
    );
    expect(destinationClient.send).toHaveBeenCalledWith(
      expect.any(DeleteObjectCommand),
    );
  });

  it("removes and rejects a source probe if the source credential can write", async () => {
    let sourceProbeExists = false;
    const sourceClient = {
      send: vi.fn(async (command) => {
        if (command instanceof GetBucketLocationCommand) return {};
        if (command instanceof PutObjectCommand) {
          sourceProbeExists = true;
          return {};
        }
        if (command instanceof DeleteObjectCommand) {
          sourceProbeExists = false;
          return {};
        }
        throw new Error("unexpected source command");
      }),
    };
    const destinationClient = {
      send: vi.fn(async (command) => {
        if (
          command instanceof GetBucketLocationCommand &&
          command.input.Bucket === "source"
        )
          throw accessDenied();
        if (command instanceof GetBucketLocationCommand) return {};
        throw new Error("unexpected destination command");
      }),
    };

    await expect(
      verifyR2CredentialSeparation({
        sourceClient,
        destinationClient,
        sourceBucket: "source",
        destinationBucket: "destination",
        probeId: "probe-id",
      }),
    ).rejects.toThrow(
      "Source R2 credential unexpectedly allowed a write; the probe was removed.",
    );
    expect(sourceProbeExists).toBe(false);
  });

  it("rejects identical source and destination buckets without sending a request", async () => {
    const client = { send: vi.fn() };
    await expect(
      verifyR2CredentialSeparation({
        sourceClient: client,
        destinationClient: client,
        sourceBucket: "same",
        destinationBucket: "same",
        probeId: "probe-id",
      }),
    ).rejects.toThrow("R2 source and destination buckets must be distinct.");
    expect(client.send).not.toHaveBeenCalled();
  });

  it("proves destination-only read/write access and removes its probe", async () => {
    const objects = new Map();
    const client = {
      send: vi.fn(async (command) => {
        if (command instanceof GetBucketLocationCommand) return {};
        if (command instanceof PutObjectCommand) {
          objects.set(command.input.Key, Buffer.from(command.input.Body));
          return {};
        }
        if (command instanceof GetObjectCommand)
          return {
            Body: {
              transformToByteArray: async () => objects.get(command.input.Key),
            },
          };
        if (command instanceof DeleteObjectCommand) {
          objects.delete(command.input.Key);
          return {};
        }
        throw new Error("unexpected command");
      }),
    };

    await verifyR2DestinationAccess({
      destinationClient: client,
      destinationBucket: "control-backups",
      probeId: "probe-id",
    });

    expect(objects.size).toBe(0);
    expect(client.send).toHaveBeenCalledWith(expect.any(DeleteObjectCommand));
  });
});
