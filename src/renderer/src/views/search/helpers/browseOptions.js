export const CHART_SERVICES = [
  { value: "netflix", label: "Netflix" },
  { value: "prime", label: "Prime" },
  { value: "disney", label: "Disney+" },
  { value: "apple", label: "Apple TV+" },
  { value: "crunchyroll", label: "Crunchyroll" },
];

export const CHART_COUNTRIES = [
  { value: "US", label: "美国" },
  { value: "ES", label: "西班牙" },
  { value: "GB", label: "英国" },
  { value: "MX", label: "墨西哥" },
  { value: "AR", label: "阿根廷" },
  { value: "CO", label: "哥伦比亚" },
  { value: "DE", label: "德国" },
  { value: "FR", label: "法国" },
  { value: "BR", label: "巴西" },
  { value: "IT", label: "意大利" },
];

export const GENRE_OPTIONS = [
  { value: "Action", label: "动作" },
  { value: "Comedy", label: "喜剧" },
  { value: "Drama", label: "剧情" },
  { value: "Horror", label: "恐怖" },
  { value: "Science Fiction", label: "科幻" },
  { value: "Thriller", label: "惊悚" },
  { value: "Animation", label: "动画" },
  { value: "Anime", label: "动漫" },
  { value: "Adventure", label: "冒险" },
  { value: "Fantasy", label: "奇幻" },
  { value: "Crime", label: "犯罪" },
  { value: "Romance", label: "爱情" },
  { value: "Documentary", label: "纪录" },
  { value: "Family", label: "家庭" },
];

function findLabel(list, value, fallback = "") {
  return list.find((item) => item.value === value)?.label || fallback || value;
}

export function chartServiceLabel(service) {
  return findLabel(CHART_SERVICES, service, "Netflix");
}

export function chartCountryLabel(country) {
  return findLabel(CHART_COUNTRIES, country, "美国");
}

export function genreLabel(genre) {
  return findLabel(GENRE_OPTIONS, genre, genre);
}

export function browseSectionTitle({
  mode,
  chartService,
  chartCountry,
  genre,
  collectionName,
}) {
  if (mode === "favorites") {
    return "我的收藏";
  }
  if (mode === "search") {
    return "检索匹配档案";
  }
  if (mode === "chart") {
    return `${chartServiceLabel(chartService)} Top 10 · ${chartCountryLabel(chartCountry)}`;
  }
  if (mode === "genre" && genre) {
    return `${genreLabel(genre)}片精选`;
  }
  if (mode === "recent") {
    return "最新收录档案";
  }
  if (mode === "collections") {
    return "系列合集馆";
  }
  if (mode === "collection") {
    return collectionName || "系列合集";
  }
  return "热门胶卷精选";
}
