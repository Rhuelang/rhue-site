// ─ Squash ────────────────────────────────────────────────────────────────────
// text deflated and base64url'd, for the playground's #code= links

export async function squash(text: string) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function unsquash(code: string) {
  const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

/** A playground link with `source` as main.rhue. The playground fills in default settings. */
export async function playgroundLink(source: string) {
  const shared = { files: { "main.rhue": source }, settings: {}, breakpoints: {} };
  return `/playground#code=${await squash(JSON.stringify(shared))}`;
}
