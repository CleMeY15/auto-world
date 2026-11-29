export function isRecetteBuild(): boolean {
  return process.env.AUTO_WORLD_DEMO_BASE_PATH === "/recette";
}

// Next embeds this value in both bundles. Native links and fetch do not apply basePath.
export function demoPath(path: string): string {
  return isRecetteBuild() ? "/recette" + path : path;
}
