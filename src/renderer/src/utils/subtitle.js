const LANG_LABELS = {
  eng: '英语',
  en: '英语',
  jpn: '日语',
  ja: '日语',
  chi: '中文',
  zho: '中文',
  zh: '中文',
  cmn: '普通话',
  yue: '粤语',
  und: '未知',
};

export function formatLangCode(code) {
  if (!code) {
    return '';
  }
  const key = String(code).toLowerCase();
  return LANG_LABELS[key] || key.toUpperCase();
}

export function parseEmbeddedSubtitleTracks(trackListJson) {
  if (!trackListJson) {
    return [];
  }
  try {
    const tracks = JSON.parse(trackListJson);
    if (!Array.isArray(tracks)) {
      return [];
    }
    return tracks
      .filter((track) => track?.type === 'sub')
      .map((track) => {
        const lang = formatLangCode(track.lang);
        const title = track.title || track['external-title'] || '';
        const label = [lang, title].filter(Boolean).join(' · ') || `字幕轨 ${track.id}`;
        return {
          id: `embedded:${track.id}`,
          trackId: track.id,
          label,
          source: 'embedded',
        };
      });
  } catch {
    return [];
  }
}

export function buildExternalSubtitleOptions(subtitles = []) {
  return subtitles.map((item) => ({
    id: `external:${item.index}`,
    fileIndex: item.index,
    label: item.name,
    streamUrl: item.streamUrl,
    source: 'external',
  }));
}
