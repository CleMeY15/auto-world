import { InfraError } from "./runtime.mjs";
import { s3Operations } from "./probes.mjs";

const apiCategories = new Map([
  ["AccessDenied", "access_denied"], ["403", "access_denied"],
  ["InvalidAccessKeyId", "invalid_key"], ["SignatureDoesNotMatch", "signature_mismatch"],
  ["NoSuchKey", "object_not_found"],
  ["NoSuchBucket", "bucket_not_found"],
  ["404", "not_found"], ["NotFound", "not_found"],
  ["503", "service_unavailable"], ["ServiceUnavailable", "service_unavailable"],
  ["500", "internal_error"], ["InternalError", "internal_error"],
]);

function classifyS3Failure(stderr = "") {
  const apiCode = stderr.match(/^(?:aws: \[ERROR\]: )?An error occurred \(([^()\r\n]+)\) when calling the /mu)?.[1];
  if (apiCode !== undefined) return [apiCategories.get(apiCode) ?? "unclassified"];

  const categories = [
    ["access_denied", /\(AccessDenied\)|\(403\)/u], ["invalid_key", /\(InvalidAccessKeyId\)/u],
    ["signature_mismatch", /\(SignatureDoesNotMatch\)/u], ["permission_denied", /Permission denied/iu],
    ["endpoint_unavailable", /Could not connect to the endpoint|Connect timeout|Read timeout/iu],
    ["invalid_cli_option", /Unknown options|Invalid choice/iu],
  ].filter(([, pattern]) => pattern.test(stderr)).map(([code]) => code);
  return categories.length ? categories : ["unclassified"];
}

export function phaseFailureRecord(phase, error, durationMs) {
  const sqlError = error instanceof InfraError ? error : error?.actual instanceof InfraError ? error.actual : undefined;
  const sqlstate = sqlError?.code === "infra_sql_failed" ? sqlError.stderr?.match(/ERROR:\s+([A-Z0-9]{5})/u)?.[1] : undefined;
  const checkLine = error?.stack?.match(/\/integration\.mjs:(\d{1,5}):\d+/u)?.[1];
  const record = { phase, status: "failed", code: error instanceof InfraError ? error.code : "assertion_failed",
    ...(sqlstate ? { sqlstate } : {}), ...(checkLine ? { checkLine: Number(checkLine) } : {}), durationMs };
  if (record.code === "infra_s3_request_failed") {
    record.s3Failure = classifyS3Failure(error.stderr);
    if (s3Operations.includes(error.s3Operation)) record.s3Operation = error.s3Operation;
  }
  return record;
}
