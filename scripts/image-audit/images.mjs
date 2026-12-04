import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

function entries(file, key) {
  const values = JSON.parse(readFileSync(file, "utf8"))[key];
  if (!values || typeof values !== "object" || Array.isArray(values) || !Object.keys(values).length) {
    throw new Error(`Expected non-empty ${key} in ${file}`);
  }
  return Object.entries(values);
}

// Every Compose file that runs images on the host, including production (ADR-0047, point 3).
export const COMPOSE_FILES = ["infra/compose.json", "infra/catalog-db/compose.json"];

export function inventory(composeFiles = COMPOSE_FILES, imagesFile = "infra/images.json") {
  const images = new Map();
  function add(service, image) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(service) ||
        typeof image !== "string" || !/^[a-z0-9][a-zA-Z0-9./:_-]*@sha256:[0-9a-f]{64}$/.test(image)) {
      throw new Error(`Invalid service or missing sha256-pinned image for ${service}`);
    }
    if (!images.has(image)) images.set(image, { service, image });
  }
  for (const composeFile of [].concat(composeFiles)) {
    for (const [service, config] of entries(composeFile, "services")) {
      add(service, config?.image);
    }
  }
  for (const [service, pin] of entries(imagesFile, "images")) {
    if (typeof pin?.repository !== "string" || !pin.repository) throw new Error(`Missing repository for ${service}`);
    add(service, `${pin.repository}@${pin.manifestDigest}`);
  }
  return [...images.values()];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ include: inventory(process.argv[2] ? [process.argv[2]] : COMPOSE_FILES, process.argv[3]) }));
}
