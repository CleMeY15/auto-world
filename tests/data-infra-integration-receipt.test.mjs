import assert from "node:assert/strict";
import { test } from "node:test";
import { phaseFailureRecord } from "../scripts/data-infra/integration-receipt.mjs";
import { InfraError } from "../scripts/data-infra/runtime.mjs";

function receipt(stderr, operation = "get-object") {
  const error = new InfraError("infra_s3_request_failed", { stderr });
  error.s3Operation = operation;
  error.stack = "    at verify (/private/integration.mjs:265:37)";
  return phaseFailureRecord("mixed-state-cold-backup-isolated-restore", error, 42);
}

test("signed S3 failures classify the CLI error code, including numeric fallbacks", () => {
  for (const [code, category] of [
    ["NoSuchKey", "object_not_found"], ["NoSuchBucket", "bucket_not_found"],
    ["404", "not_found"], ["NotFound", "not_found"],
    ["ServiceUnavailable", "service_unavailable"], ["503", "service_unavailable"],
    ["InternalError", "internal_error"], ["500", "internal_error"],
    ["AccessDenied", "access_denied"], ["403", "access_denied"],
    ["InvalidAccessKeyId", "invalid_key"], ["SignatureDoesNotMatch", "signature_mismatch"],
  ]) {
    const stderr = `aws: [ERROR]: An error occurred (${code}) when calling the GetObject operation: private detail`;
    assert.deepEqual(receipt(stderr).s3Failure, [category], code);
  }
  assert.deepEqual(receipt("An error occurred (503) when calling the HeadBucket operation (reached max retries: 2): Service Unavailable", "head-bucket").s3Failure, ["service_unavailable"]);
  assert.deepEqual(receipt('Could not connect to the endpoint URL: "http://private/"').s3Failure, ["endpoint_unavailable"]);
  assert.deepEqual(receipt("aws: [ERROR]: Found invalid choice 'option'").s3Failure, ["invalid_cli_option"]);
  assert.deepEqual(receipt("Permission denied\nUnknown options").s3Failure, ["permission_denied", "invalid_cli_option"]);
});

test("failure receipt preserves the phase contract and emits only predefined S3 details", () => {
  const stderr = "An error occurred (PrivateCode) when calling the GetObject operation: (InternalError) (403) Permission denied: key URL header payload";
  assert.deepEqual(receipt(stderr), {
    phase: "mixed-state-cold-backup-isolated-restore", status: "failed", code: "infra_s3_request_failed",
    checkLine: 265, durationMs: 42, s3Failure: ["unclassified"], s3Operation: "get-object",
  });
  assert.deepEqual(receipt(undefined).s3Failure, ["unclassified"]);
  assert.equal(Object.hasOwn(receipt(stderr, "private-operation"), "s3Operation"), false);
  assert.deepEqual(phaseFailureRecord("other", new Error(stderr), 1), {
    phase: "other", status: "failed", code: "assertion_failed", durationMs: 1,
  });
});
