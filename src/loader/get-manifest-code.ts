import { MANIFEST_PLACEHOLDER } from "../shared/manifest.ts";

/**
 * The manifest of the browser builds' assets, which the plugin writes into
 * the server bundle, the `flush` through which compiled pages and lazily
 * loaded templates link theirs (the compiler's `linkAssets`), and what
 * `<webpack-assets>` renders.
 */
export default (): string => `\
const manifest = ${MANIFEST_PLACEHOLDER};
export default manifest;

// Check if public path is relative, if not we'll set the crossorigin attribute on scripts.
const crossorigin = new URL(__webpack_public_path__, "file:").protocol !== "file:";

export function flush($global, type, id) {
  const assets = manifest.getAssets(manifest.entries[id], $global.buildName);
  return type === "block"
    ? styles($global, assets?.css)
    : scripts($global, assets?.js, { crossorigin, async: true });
}

export function renderAssets($global, { entry, scriptAttrs, styleAttrs }) {
  const assets = manifest.getAssets(entry, $global.buildName);
  return scripts($global, assets.js, scriptAttrs) + styles($global, assets.css, styleAttrs);
}

function scripts($global, files, attrs) {
  const nonce = $global.cspNonce;
  return link($global, files, src => \`<script\${toAttrs({ src, nonce, ...attrs })}></script>\`);
}

function styles($global, files, attrs) {
  return link($global, files, href => \`<link\${toAttrs({ rel: "stylesheet", href, ...attrs })}>\`);
}

// Skips what the page already has.
function link($global, files, toTag) {
  const written = ($global.___writtenAssets ||= new Set());
  let html = "";
  for (const file of files || []) {
    if (!written.has(file)) {
      written.add(file);
      html += toTag(__webpack_public_path__ + file);
    }
  }
  return html;
}

function toAttrs(attrs) {
  let html = "";
  for (const name in attrs) {
    const value = attrs[name];
    if (value === true) html += \` \${name}\`;
    else if (value != null && value !== false) {
      html += \` \${name}="\${String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"\`;
    }
  }
  return html;
}
`;
