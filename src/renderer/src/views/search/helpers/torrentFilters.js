import { hasChineseTorrent } from "@renderer/utils/torrentChinese";

const ZH_AUDIO_CODES = new Set([
  "zh",
  "chi",
  "zho",
  "zh-cn",
  "zh-tw",
  "zh-hans",
  "zh-hant",
  "cmn",
]);

function audioLangCodes(torrent = {}) {
  const spec = torrent.trueSpec?.audioTracks;
  if (Array.isArray(spec) && spec.length) {
    return spec.map((item) => item.lang);
  }
  return Array.isArray(torrent.languages) ? torrent.languages : [];
}

export function matchChineseAudio(torrent = {}) {
  return audioLangCodes(torrent).some((code) =>
    ZH_AUDIO_CODES.has(
      String(code || "")
        .trim()
        .toLowerCase(),
    ),
  );
}

export function filterTorrents(
  list = [],
  { verifiedOnly = false, audioLang = "", chineseFilterOn = false } = {},
) {
  return list.filter((torrent) => {
    if (chineseFilterOn && !hasChineseTorrent(torrent)) {
      return false;
    }
    if (verifiedOnly && !torrent.verified) {
      return false;
    }
    if (audioLang === "zh" && !matchChineseAudio(torrent)) {
      return false;
    }
    return true;
  });
}

export function sortTorrents(list = [], sortBy = "score") {
  return [...list].sort((a, b) => {
    if (sortBy === "seeders") {
      const seederDiff = (b.seeders || 0) - (a.seeders || 0);
      if (seederDiff !== 0) {
        return seederDiff;
      }
      return (b.qualityScore || 0) - (a.qualityScore || 0);
    }
    if (sortBy === "size") {
      return (Number(b.sizeBytes) || 0) - (Number(a.sizeBytes) || 0);
    }
    const scoreDiff = (b.qualityScore || 0) - (a.qualityScore || 0);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }
    return (b.seeders || 0) - (a.seeders || 0);
  });
}

export function applyTorrentView(
  list = [],
  {
    sortBy = "score",
    verifiedOnly = false,
    audioLang = "",
    chineseFilterOn = false,
  } = {},
) {
  return sortTorrents(
    filterTorrents(list, { verifiedOnly, audioLang, chineseFilterOn }),
    sortBy,
  );
}

const QUALITY_RULES = [
  { key: "2160p", label: "4K / UHD", match: (q) => /2160|4k|uhd/i.test(q) },
  { key: "1080p", label: "1080P", match: (q) => /1080/.test(q) },
  { key: "720p", label: "720P", match: (q) => /720/.test(q) },
];

export function groupTorrentsByQuality(list = []) {
  const buckets = {
    "2160p": [],
    "1080p": [],
    "720p": [],
    other: [],
  };
  for (const torrent of list) {
    const quality = String(torrent.quality || "");
    const hit = QUALITY_RULES.find((row) => row.match(quality));
    buckets[hit ? hit.key : "other"].push(torrent);
  }
  const labels = {
    "2160p": "4K / UHD",
    "1080p": "1080P",
    "720p": "720P",
    other: "其他画质",
  };
  return ["2160p", "1080p", "720p", "other"]
    .filter((key) => buckets[key].length)
    .map((key) => {
      const items = buckets[key];
      const seeders = items.reduce(
        (max, torrent) => Math.max(max, Number(torrent.seeders) || 0),
        0,
      );
      const sizes = items
        .map((torrent) => Number(torrent.sizeBytes) || 0)
        .filter((size) => size > 0)
        .sort((a, b) => a - b);
      const sizeHint = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
      return {
        key,
        label: labels[key],
        items,
        count: items.length,
        seeders,
        sizeHint,
      };
    });
}

export function describeTorrentEmpty({
  rawCount = 0,
  filteredCount = 0,
  chineseFilterOn = false,
  verifiedOnly = false,
  audioLang = "",
} = {}) {
  if (filteredCount > 0) {
    return "";
  }
  if (!rawCount) {
    return "none";
  }
  if (chineseFilterOn && !verifiedOnly && audioLang !== "zh") {
    return "zh-sub";
  }
  if (verifiedOnly && !chineseFilterOn && audioLang !== "zh") {
    return "verified";
  }
  if (audioLang === "zh" && !verifiedOnly && !chineseFilterOn) {
    return "zh-audio";
  }
  return "filtered";
}
