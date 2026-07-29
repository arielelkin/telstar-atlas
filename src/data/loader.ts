import { gunzip, strFromU8 } from "fflate";
import type {
  BallDataset,
  BallRecord,
  DatasetLoadOptions,
  DatasetLoadPhase,
  DatasetLoadProgress,
} from "../domain/types";
import { createAtlasEntries } from "../math/metadata";
import { validateBall } from "../math/validate";
import { normalizeBallDataset, parseRawBallDataset } from "./schema";

export const PUBLISHED_BALL_COUNT = 1_812;

export class DatasetLoadError extends Error {
  public readonly phase: DatasetLoadPhase;
  public override readonly cause?: unknown;

  public constructor(
    phase: DatasetLoadPhase,
    message: string,
    cause?: unknown,
  ) {
    super(message);
    this.name = "DatasetLoadError";
    this.phase = phase;
    if (cause !== undefined) this.cause = cause;
  }
}

function report(
  options: DatasetLoadOptions,
  progress: DatasetLoadProgress,
): void {
  options.onProgress?.(progress);
}

function concatenateChunks(
  chunks: readonly Uint8Array[],
  byteLength: number,
): Uint8Array {
  const result = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function download(
  url: string | URL,
  options: DatasetLoadOptions,
): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await fetch(
      url,
      options.signal === undefined ? {} : { signal: options.signal },
    );
  } catch (error) {
    throw new DatasetLoadError(
      "download",
      `Could not download the ball dataset from ${String(url)}.`,
      error,
    );
  }
  if (!response.ok) {
    throw new DatasetLoadError(
      "download",
      `Dataset request failed with HTTP ${response.status} ${response.statusText}.`,
    );
  }

  const totalHeader = response.headers.get("content-length");
  const parsedTotal = totalHeader === null ? NaN : Number(totalHeader);
  const total = Number.isFinite(parsedTotal) ? parsedTotal : undefined;
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    report(options, {
      phase: "download",
      loaded: bytes.byteLength,
      total: bytes.byteLength,
      fraction: 1,
      message: "Dataset downloaded.",
    });
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    report(options, {
      phase: "download",
      loaded,
      ...(total === undefined ? {} : { total, fraction: loaded / total }),
      message:
        total === undefined
          ? `Downloaded ${loaded.toLocaleString()} bytes.`
          : `Downloaded ${Math.round((loaded / total) * 100)}%.`,
    });
  }
  return concatenateChunks(chunks, loaded);
}

function decompress(
  compressed: Uint8Array,
  options: DatasetLoadOptions,
): Promise<Uint8Array> {
  report(options, {
    phase: "decompress",
    loaded: 0,
    total: compressed.byteLength,
    fraction: 0,
    message: "Decompressing dataset…",
  });
  const gzipMagic = compressed[0] === 0x1f && compressed[1] === 0x8b;
  const firstContentByte = compressed.find(
    (byte) => byte !== 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d,
  );
  const looksLikeJson = firstContentByte === 0x7b || firstContentByte === 0x5b;
  // Servers may attach `Content-Encoding: gzip` to a `.gz` asset. Fetch then
  // transparently decodes the response body before exposing it to JavaScript.
  if (!gzipMagic && looksLikeJson) {
    report(options, {
      phase: "decompress",
      loaded: compressed.byteLength,
      total: compressed.byteLength,
      fraction: 1,
      message: "Dataset was decoded by the server.",
    });
    return Promise.resolve(compressed);
  }
  if (!gzipMagic) {
    return Promise.reject(
      new DatasetLoadError(
        "decompress",
        "The downloaded file is neither gzip data nor decoded JSON.",
      ),
    );
  }
  return new Promise((resolve, reject) => {
    gunzip(compressed, (error, result) => {
      if (error) {
        reject(
          new DatasetLoadError(
            "decompress",
            "The downloaded file is not a valid gzip dataset.",
            error,
          ),
        );
        return;
      }
      report(options, {
        phase: "decompress",
        loaded: compressed.byteLength,
        total: compressed.byteLength,
        fraction: 1,
        message: "Dataset decompressed.",
      });
      resolve(result);
    });
  });
}

export async function decodeBallDataset(
  compressed: Uint8Array,
  options: DatasetLoadOptions = {},
): Promise<BallDataset> {
  const decompressed = await decompress(compressed, options);
  report(options, {
    phase: "parse",
    loaded: 0,
    message: "Parsing dataset…",
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(strFromU8(decompressed)) as unknown;
  } catch (error) {
    throw new DatasetLoadError(
      "parse",
      "The decompressed dataset is not valid JSON.",
      error,
    );
  }
  report(options, {
    phase: "derive",
    loaded: 0,
    message: "Normalizing records and deriving mathematical metadata…",
  });

  let balls: readonly BallRecord[];
  let entries: BallDataset["entries"];
  let schemaVersion = 0;
  let processingPhase: "derive" | "validate" = "derive";
  try {
    const raw = parseRawBallDataset(parsed, options.expectedBallCount);
    schemaVersion = raw.schemaVersion;
    balls = normalizeBallDataset(raw);
    const referenceBall = balls[0];
    if (!referenceBall) {
      throw new Error("The dataset contains no balls.");
    }
    entries = createAtlasEntries(balls, referenceBall);
    processingPhase = "validate";
    report(options, {
      phase: "validate",
      loaded: 0,
      total: balls.length,
      fraction: 0,
      message: "Validating dataset schema and topology…",
    });
    if (options.validateTopology ?? true) {
      const issues = entries.flatMap(({ ball, metadata }) =>
        validateBall(ball, { topology: metadata.topology }).issues,
      );
      const validation = {
        valid: issues.every((issue) => issue.severity !== "error"),
        issues,
      };
      if (!validation.valid) {
        const first = validation.issues[0];
        throw new Error(
          `${validation.issues.length} validation issue(s); ${first?.message ?? "unknown issue"}`,
        );
      }
    }
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";
    throw new DatasetLoadError(
      processingPhase,
      processingPhase === "derive"
        ? `Mathematical metadata could not be derived.${detail}`
        : `The dataset does not match the C₆₀ fullerene schema.${detail}`,
      error,
    );
  }
  const referenceBall = balls[0];
  if (!referenceBall) {
    throw new DatasetLoadError("derive", "The dataset contains no balls.");
  }
  report(options, {
    phase: "complete",
    loaded: balls.length,
    total: balls.length,
    fraction: 1,
    message: `${balls.length.toLocaleString()} balls ready.`,
  });
  return {
    schemaVersion,
    balls,
    entries,
    referenceBallId: referenceBall.id,
  };
}

export async function loadBallDataset(
  url: string | URL = "/balls.json.gz",
  options: DatasetLoadOptions = {},
): Promise<BallDataset> {
  const bytes = await download(url, options);
  return decodeBallDataset(bytes, {
    ...options,
    expectedBallCount: options.expectedBallCount ?? PUBLISHED_BALL_COUNT,
  });
}
