import type { Region } from "./types";

export const REGION_LABELS: Record<Region, string> = {
  shahniya: "شهنیا",
  bordkhun: "بردخون",
  khormuj: "خورموج",
  kaki: "کاکی",
  dashti: "دشتی",
  other: "جای دیگه",
};

export const CATEGORY_LABELS: Record<string, string> = {
  greeting: "سلام و احوال‌پرسی",
  daily: "روزمره",
  family: "خانواده",
  food: "غذا",
  kitchen: "آشپزخونه",
  market: "بازار",
  sea: "دریا",
  farming: "کشاورزی",
  weather: "آب و هوا",
  health: "سلامتی",
  home: "خونه",
  work: "کار",
  travel: "سفر",
  school: "مدرسه",
  nature: "طبیعت",
  time: "زمان",
  numbers: "عددها",
  body: "بدن",
  feelings: "احساسات",
  customs: "رسم و رسوم",
  clothing: "لباس",
  children: "بچه‌ها",
  colors: "رنگ‌ها",
  modern: "زندگی امروزی",
  grammar: "دستور زبان",
  verbs: "فعل‌ها",
  request: "خواهش و درخواست",
  questions: "سؤال‌ها",
  describe: "توصیف",
  expressions: "اصطلاحات",
  knowledge: "دانستنی",
  advice: "نصیحت",
  assistant: "دستیار",
  howto: "چطوری",
  language: "زبان",
  story: "قصه",
  general: "عمومی",
};

export const categoryLabel = (c: string) => CATEGORY_LABELS[c] ?? c;

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
export const faNum = (n: number) =>
  n.toLocaleString("en-US").replace(/\d/g, (d) => FA_DIGITS[Number(d)]).replace(/,/g, "٬");
