// Language: Portuguese first, English second. No keys and no dictionaries: every string is written in both languages
// where it is used, so parallel work never collides on a shared file.
//   T("Cidades", "Cities")      → text in the current language
//   tx(obj, "name")             → obj.name (pt-BR), or obj.name_en when the language is English and it exists
// The language comes from ?lang=pt|en, then localStorage, then "pt". setLang() stores it and reloads.
const KEY = "brhex-lang";
function initial() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || "").get("lang");
    if (q === "pt" || q === "en") return q;
    const s = globalThis.localStorage?.getItem(KEY);
    if (s === "pt" || s === "en") return s;
  } catch { /* storage blocked */ }
  return "pt";
}
export const LANG = initial();
export const LOCALE = LANG === "en" ? "en-US" : "pt-BR";
export const T = (pt, en) => (LANG === "en" && en != null ? en : pt);
export const tx = (obj, key) => (obj == null ? undefined : LANG === "en" && obj[`${key}_en`] != null ? obj[`${key}_en`] : obj[key]);
export function setLang(lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* ignore */ }
  const u = new URL(location.href);
  u.searchParams.set("lang", lang);
  location.href = u.href;
}
