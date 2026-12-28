// Updates playlist.m3u from a source you have permission to use.
// If the source blocks or fails, the existing file is left untouched.
import { readFile, writeFile, rename } from "node:fs/promises";

const OUTPUT = "playlist.m3u";
const url = process.env.SOURCE_URL?.trim();

// Shows a yellow warning on the run page; the job still succeeds.
function keepExisting(reason) {
  console.log(`::warning title=Playlist not updated::${reason} Existing ${OUTPUT} was left unchanged.`);
}

function fail(reason) {
  console.log(`::error title=Playlist update failed::${reason}`);
  process.exitCode = 1;
}

async function main() {
  if (!url) return fail("SOURCE_URL is empty. Set it in repository variables or the run input.");

  let res, body;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": "yggk864h-playlist-updater (+https://github.com/ahan443/yggk864h)" },
      signal: AbortSignal.timeout(30_000),
    });
    body = (await res.text()).replace(/^\uFEFF/, "").trimStart();
  } catch (err) {
    return keepExisting(`Could not reach the source (${err.name}).`);
  }

  // Blocks: respect them. No retries, no workarounds.
  if (res.headers.get("cf-mitigated") === "challenge" || body.includes("<title>Just a moment...")) {
    return keepExisting(`Cloudflare challenge (HTTP ${res.status}): the site does not accept this automated request.`);
  }
  if ([401, 403, 429].includes(res.status)) {
    return keepExisting(`Access refused (HTTP ${res.status}).`);
  }
  if (res.status >= 500) return keepExisting(`Source server error (HTTP ${res.status}).`);
  if (!res.ok) return fail(`HTTP ${res.status}. Check that SOURCE_URL is correct.`);

  if (body.startsWith("{")) return keepExisting("Source returned JSON (likely an error or block message), not a playlist.");
  if (!body.startsWith("#EXTM3U") || !body.includes("#EXTINF")) {
    return keepExisting("Response is not a valid, non-empty M3U playlist.");
  }

  const old = await readFile(OUTPUT, "utf8").catch(() => null);
  if (old === body) return console.log("Playlist is already up to date.");

  await writeFile(`${OUTPUT}.tmp`, body, "utf8");
  await rename(`${OUTPUT}.tmp`, OUTPUT);
  console.log(`Updated ${OUTPUT} (${body.match(/^#EXTINF/gm)?.length ?? 0} entries).`);
}

await main().catch((err) => fail(err.message));
