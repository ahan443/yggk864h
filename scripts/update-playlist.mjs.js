import fs from "node:fs/promises";

const SOURCE_URL = process.env.SOURCE_URL || "https://ranapk-playlist.site/SONYBD.php";
const OUTPUT_FILE = process.env.OUTPUT_FILE || "playlist.m3u";
const USER_AGENT =
  process.env.USER_AGENT ||
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Mobile Safari/537.36";

function isBlockedJson(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return false;
  try {
    const obj = JSON.parse(trimmed);
    return Boolean(obj && typeof obj === "object" && "error" in obj);
  } catch {
    return false;
  }
}

async function main() {
  const origin = new URL(SOURCE_URL).origin;
  const res = await fetch(SOURCE_URL, {
    redirect: "follow",
    headers: {
      "User-Agent": USER_AGENT,
      Referer: `${origin}/`,
      Origin: origin,
      Accept: "*/*",
    },
  });

  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  if (isBlockedJson(text)) throw new Error(`Blocked by upstream: ${text.slice(0, 200)}`);
  if (!text.includes("#EXTINF") && !/https?:\/\//i.test(text)) {
    throw new Error("Response does not look like an M3U playlist");
  }

  await fs.writeFile(OUTPUT_FILE, text.endsWith("\n") ? text : `${text}\n`, "utf8");
  console.log(`Wrote ${OUTPUT_FILE} (${text.length} bytes)`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});