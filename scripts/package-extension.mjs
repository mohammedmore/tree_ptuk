#!/usr/bin/env node
/**
 * Builds a clean, Chrome Web Store & Microsoft Edge Add-ons compliant ZIP
 * from `extension/`, excluding documentation and dev files.
 * Writes both `store-assets/ptuk-edugate-extension-v<version>.zip` and
 * `public/ptuk-edugate-extension.zip`.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const EXT_DIR = join(ROOT, "extension");
const STORE_ASSETS_DIR = join(ROOT, "store-assets");
const PUBLIC_ZIP = join(ROOT, "public", "ptuk-edugate-extension.zip");

const RUNTIME_FILES = [
  "manifest.json",
  "background.js",
  "extractor.js",
  "sectionsExtractor.js",
  "popup.html",
  "popup.css",
  "popup.js",
  "icons/icon-16.png",
  "icons/icon-48.png",
  "icons/icon-128.png",
];

function readPngDimensions(filePath) {
  const buf = readFileSync(filePath);
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") {
    throw new Error(`Not a valid PNG file: ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function main() {
  const manifestPath = join(EXT_DIR, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

  if (manifest.manifest_version !== 3) {
    throw new Error("manifest_version must be 3");
  }
  if (!manifest.name || manifest.name.length > 75) {
    throw new Error(`manifest.name must be 1..75 chars (got ${manifest.name?.length ?? 0})`);
  }
  if (!manifest.description || manifest.description.length > 132) {
    throw new Error(
      `manifest.description must be 1..132 chars (got ${manifest.description?.length ?? 0})`,
    );
  }
  const hasLocalhostHost = (manifest.host_permissions || []).some(
    (h) => h.includes("localhost") || h.includes("127.0.0.1"),
  );
  if (hasLocalhostHost) {
    throw new Error("Production store manifest must not include localhost host_permissions");
  }

  for (const rel of RUNTIME_FILES) {
    const full = join(EXT_DIR, rel);
    if (!existsSync(full)) {
      throw new Error(`Missing required extension file: extension/${rel}`);
    }
  }

  for (const [sizeStr, relIcon] of Object.entries(manifest.icons || {})) {
    const expected = Number(sizeStr);
    const { width, height } = readPngDimensions(join(EXT_DIR, relIcon));
    if (width !== expected || height !== expected) {
      throw new Error(
        `Icon ${relIcon} dimensions ${width}x${height} do not match declared ${expected}x${expected}`,
      );
    }
  }

  mkdirSync(STORE_ASSETS_DIR, { recursive: true });
  const versionedZip = join(
    STORE_ASSETS_DIR,
    `ptuk-edugate-extension-v${manifest.version}.zip`,
  );
  rmSync(versionedZip, { force: true });
  rmSync(PUBLIC_ZIP, { force: true });

  // Use python3's deterministic zipfile writer (preinstalled on Linux/macOS CI & devbox)
  const pyScript = `
import os, sys, zipfile
ext_dir, out_zip = sys.argv[1], sys.argv[2]
files = sys.argv[3:]
with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for rel in files:
        zf.write(os.path.join(ext_dir, rel), rel)
`;
  execFileSync("python3", ["-c", pyScript, EXT_DIR, versionedZip, ...RUNTIME_FILES], {
    stdio: "inherit",
  });

  copyFileSync(versionedZip, PUBLIC_ZIP);
  copyFileSync(
    join(EXT_DIR, "icons", "icon-128.png"),
    join(STORE_ASSETS_DIR, "store-icon-128.png"),
  );

  console.log(`✅ Packaged clean store ZIP: ${versionedZip}`);
  console.log(`✅ Updated website download: ${PUBLIC_ZIP}`);
}

main();
