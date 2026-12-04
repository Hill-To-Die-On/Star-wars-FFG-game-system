import test from "node:test";
import assert from "node:assert/strict";
import {
  RELEASE_REPOSITORY_URL, UPDATE_MANIFEST_URL, assertChannelManifest,
  assertPublishedRelease, releasedAssetURLs, shouldAdvance,
} from "../scripts/release-channel.mjs";

const TAG = "v0.5.5";
const assets = releasedAssetURLs(TAG);
const release = {
  tag_name: TAG, draft: false, prerelease: true, published_at: "2026-12-04T09:00:00Z",
  assets: [["system.json", assets.manifest], ["star-wars-ffg.zip", assets.download]]
    .map(([name, browser_download_url]) => ({ name, browser_download_url, size: 1, state: "uploaded" })),
};
const channel = (version) => ({
  id: "star-wars-ffg", version, url: RELEASE_REPOSITORY_URL, manifest: UPDATE_MANIFEST_URL,
  download: releasedAssetURLs("v" + version).download,
  compatibility: { minimum: "14", verified: "14.371", maximum: "14" },
});

test("both published Betas and 1.0-style releases are eligible when the assets are complete", () => {
  assert.deepEqual(assertPublishedRelease(release, TAG), assets);
  assert.deepEqual(assertPublishedRelease({ ...release, prerelease: false }, TAG), assets);
  assert.throws(() => assertPublishedRelease({ ...release, draft: true }, TAG));
  assert.throws(() => assertPublishedRelease({ ...release, assets: release.assets.slice(0, 1) }, TAG));
  assert.throws(() => assertPublishedRelease({ ...release, assets: release.assets.map(a => ({ ...a, state: "new" })) }, TAG));
  assert.throws(() => releasedAssetURLs("v0.5.5/other"));
});

test("release data cannot substitute links, another package or another update channel", () => {
  const valid = channel("0.5.5");
  assert.doesNotThrow(() => assertChannelManifest(valid, TAG));
  for (const patch of [{ download: "https://unrelated.example/zip" }, { id: "other" },
    { version: "0.5.4" }, { manifest: assets.manifest }, { compatibility: null }]) {
    assert.throws(() => assertChannelManifest({ ...valid, ...patch }, TAG));
  }
});

test("the channel can advance from Beta to 1.0 but cannot move backwards or repeat the same release", () => {
  assert.equal(shouldAdvance(channel("0.5.5"), null), true);
  assert.equal(shouldAdvance(channel("0.5.10"), channel("0.5.9")), true);
  assert.equal(shouldAdvance(channel("1.0.0"), channel("0.5.10")), true);
  assert.equal(shouldAdvance(channel("0.5.5"), channel("0.5.5")), false);
  assert.equal(shouldAdvance(channel("0.5.9"), channel("1.0.0")), false);
});
