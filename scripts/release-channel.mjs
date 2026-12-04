import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const RELEASE_REPOSITORY = "Hill-To-Die-On/Star-wars-FFG-game-system";
export const RELEASE_REPOSITORY_URL = "https://github.com/" + RELEASE_REPOSITORY;
export const UPDATE_BRANCH = "release-manifest";
export const UPDATE_MANIFEST_URL = "https://raw.githubusercontent.com/" + RELEASE_REPOSITORY + "/" + UPDATE_BRANCH + "/system.json";

const versionPattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

export function releaseVersion(tag) {
  if (typeof tag !== "string" || tag[0] !== "v" || !versionPattern.test(tag.slice(1))) {
    throw new Error("Expected a numeric release tag, such as v0.5.5");
  }
  return tag.slice(1);
}

export function releasedAssetURLs(tag) {
  releaseVersion(tag);
  const base = RELEASE_REPOSITORY_URL + "/releases/download/" + tag;
  return { manifest: base + "/system.json", download: base + "/star-wars-ffg.zip" };
}

export function assertPublishedRelease(release, tag) {
  const assets = releasedAssetURLs(tag);
  if (release?.tag_name !== tag || release.draft !== false || !release.published_at || !Array.isArray(release.assets)) {
    throw new Error("Expected the requested published GitHub release");
  }
  for (const [name, href] of [["system.json", assets.manifest], ["star-wars-ffg.zip", assets.download]]) {
    if (!release.assets.some(asset => asset.name === name && asset.state === "uploaded" && asset.size > 0 && asset.browser_download_url === href)) {
      throw new Error("Published release is missing " + name);
    }
  }
  return assets;
}

export function assertChannelManifest(manifest, tag) {
  const { download } = releasedAssetURLs(tag);
  if (manifest?.id !== "star-wars-ffg" || manifest.version !== releaseVersion(tag) ||
      manifest.url !== RELEASE_REPOSITORY_URL || manifest.manifest !== UPDATE_MANIFEST_URL ||
      manifest.download !== download || !manifest.compatibility?.minimum || !manifest.compatibility?.verified ||
      !manifest.compatibility?.maximum) {
    throw new Error("Release manifest does not match the package, update channel and versioned download");
  }
}

export function shouldAdvance(published, existing) {
  if (!existing) return true;
  assertChannelManifest(existing, "v" + existing.version);
  const previous = existing.version.split(".").map(Number);
  const next = published.version.split(".").map(Number);
  const index = next.findIndex((value, i) => value !== previous[i]);
  return index !== -1 && next[index] > previous[index];
}

async function load(url, fetcher = fetch) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error("Could not read published release data (HTTP " + response.status + ")");
  return await response.text();
}

async function main([tag, existingPath, outputPath]) {
  releaseVersion(tag);
  if (!existingPath || !outputPath) throw new Error("Expected tag, current manifest path (or -) and output path");
  const release = JSON.parse(await load("https://api.github.com/repos/" + RELEASE_REPOSITORY + "/releases/tags/" + tag));
  const assets = assertPublishedRelease(release, tag);
  const raw = await load(assets.manifest);
  const manifest = JSON.parse(raw);
  assertChannelManifest(manifest, tag);
  const existing = existingPath === "-" ? null : JSON.parse(await readFile(existingPath, "utf8"));
  if (!shouldAdvance(manifest, existing)) {
    console.log("The channel is already at this version or newer.");
    return;
  }
  await writeFile(outputPath, raw, { flag: "wx" });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await main(process.argv.slice(2));
