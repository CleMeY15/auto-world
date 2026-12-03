import { readFileSync } from "node:fs";

const { services } = JSON.parse(readFileSync(process.argv[2] ?? "infra/compose.json", "utf8"));
if (!services || typeof services !== "object" || Array.isArray(services) || !Object.keys(services).length) {
  throw new Error("Expected a non-empty services object");
}

const include = Object.entries(services).map(([service, config]) => {
  const image = config?.image;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(service) ||
      typeof image !== "string" || !/^[a-z0-9][a-zA-Z0-9./:_-]*@sha256:[0-9a-f]{64}$/.test(image)) {
    throw new Error(`Invalid service or missing sha256-pinned image for ${service}`);
  }
  return { service, image };
});
console.log(JSON.stringify({ include }));
