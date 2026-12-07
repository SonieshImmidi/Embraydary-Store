import type { EmbPattern } from "@guillaumemmm/tsembroidery";

const imageTypes = new Map([
  ["bmp", "image/bmp"],
  ["jpeg", "image/jpeg"],
  ["jpg", "image/jpeg"],
  ["png", "image/png"],
  ["svg", "image/svg+xml"],
]);

const embroideryExtensions = new Set(["dst", "exp", "jef", "pes", "vp3", "xxx"]);

const MAX_PREVIEW_SOURCE_BYTES = 5 * 1024 * 1024;
const MAX_PREVIEW_STITCHES = 500_000;
const MAX_PREVIEW_SVG_CHARACTERS = 5_000_000;

export function supportsPreview(extension: string): boolean {
  const normalized = extension.toLowerCase().replace(/^\./, "");
  return imageTypes.has(normalized) || embroideryExtensions.has(normalized);
}

export async function createPreviewBlob(extension: string, source: Blob): Promise<Blob> {
  const normalized = extension.toLowerCase().replace(/^\./, "");
  if (source.size > MAX_PREVIEW_SOURCE_BYTES) {
    throw new Error("This file is too large to preview in the browser.");
  }

  const imageType = imageTypes.get(normalized);
  if (imageType) {
    return new Blob([source], { type: imageType });
  }

  if (!embroideryExtensions.has(normalized)) {
    throw new Error(`Automatic previews are not supported for .${normalized} files.`);
  }

  const { readDst, readExp, readJef, readPes, readVp3, readXxx, writeSvg } =
    await import("@guillaumemmm/tsembroidery");
  const embroideryReaders = new Map<string, (bytes: Uint8Array) => EmbPattern>([
    ["dst", readDst],
    ["exp", readExp],
    ["jef", readJef],
    ["pes", readPes],
    ["vp3", readVp3],
    ["xxx", readXxx],
  ]);
  const reader = embroideryReaders.get(normalized);
  if (!reader) throw new Error(`Automatic previews are not supported for .${normalized} files.`);

  const pattern = reader(new Uint8Array(await source.arrayBuffer()));
  if (pattern.stitches.length === 0) {
    throw new Error("No stitches were found in this design.");
  }
  if (pattern.stitches.length > MAX_PREVIEW_STITCHES) {
    throw new Error("This design has too many stitches to preview in the browser.");
  }

  const svg = writeSvg(pattern);
  if (svg.length > MAX_PREVIEW_SVG_CHARACTERS) {
    throw new Error("The generated preview is too large to display.");
  }
  return new Blob([svg], { type: "image/svg+xml" });
}
