// === Suggestion Chips ===
// Each entry: [icon, label]. 4 are picked at random per session.

export const SUGGESTIONS: [icon: string, label: string][] = [
  ["code", "Kod yazmama yardım et"],
  ["code_blocks", "Kodumdaki hatayı bul"],
  ["terminal", "Bir betik yaz"],
  ["article", "E-posta taslağı hazırla"],
  ["edit_note", "Metnimi düzelt"],
  ["summarize", "Bunu özetle"],
  ["school", "Bir konuyu anlat"],
  ["quiz", "Beni bir konuda sına"],
  ["lightbulb", "Fikir üretelim"],
  ["auto_stories", "Bir hikaye anlat"],
  ["checklist", "Günümü planla"],
  ["translate", "Bir şey çevir"],
  ["troubleshoot", "Karar vermeme yardım et"],
  ["balance", "Artı ve eksileri tart"],
  ["work", "Mülakata hazırlan"],
  ["restaurant", "Bir tarif öner"],
  ["travel_explore", "Gezi planla"],
  ["calculate", "Matematiği adım adım çöz"],
];

// === Greeting Context Groups ===
// Groups pair tonally consistent greetings and subtitles. The picker selects
// a random group from the time-of-day pool, then one greeting and one subtitle
// from that group. This prevents tonal mismatches.

export interface ContextGroup {
  greetings: string[];
  subtitles: string[];
}

export const MORNING_GROUPS: ContextGroup[] = [
  {
    greetings: ["Günaydın", "Yeni bir gün"],
    subtitles: ["Bugün ne yapıyoruz?", "Nereden başlayalım?"],
  },
];

export const AFTERNOON_GROUPS: ContextGroup[] = [
  {
    greetings: ["İyi günler", "Merhaba"],
    subtitles: ["Ne üzerinde çalışıyoruz?", "Nasıl yardımcı olabilirim?"],
  },
];

export const EVENING_GROUPS: ContextGroup[] = [
  {
    greetings: ["İyi akşamlar", "Günün nasıl geçti?"],
    subtitles: ["Aklında ne var?", "Günü birlikte toparlayalım mı?"],
  },
];

export const NIGHT_GROUPS: ContextGroup[] = [
  {
    greetings: ["İyi geceler", "Hâlâ ayakta mısın?"],
    subtitles: ["Bu saatte aklında ne var?", "Birlikte bakalım"],
  },
];
