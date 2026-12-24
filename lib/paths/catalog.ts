// "Caminos": curated sets of verses a user adds in one tap. Only references
// live here; the text comes from API.Bible in the user's own version, like
// any other verse. Starting a path creates a collection with its title, so
// each one also becomes a constellation in the sky.

import type { CardColorId, CollectionColorId, VerseIconId } from "@/lib/catalog";

export type PathVerse = { ref: string; icon: VerseIconId };

export type VersePath = {
  id: string;
  icon: VerseIconId;
  color: CardColorId; // cover
  collectionColor: CollectionColorId;
  title: { es: string; en: string }; // also the collection's name (40 max)
  body: { es: string; en: string };
  verses: PathVerse[];
};

export const PATHS: readonly VersePath[] = [
  {
    id: "first-steps",
    icon: "seed",
    color: "emerald",
    collectionColor: "emerald",
    title: { es: "Primeros pasos", en: "First steps" },
    body: {
      es: "Siete versos cortos y muy queridos para empezar a memorizar.",
      en: "Seven short, much loved verses to start memorizing.",
    },
    verses: [
      { ref: "GEN.1.1", icon: "sun" },
      { ref: "PSA.23.1", icon: "sheep" },
      { ref: "JHN.14.6", icon: "door" },
      { ref: "PHP.4.13", icon: "trophy" },
      { ref: "JOS.1.9", icon: "lion" },
      { ref: "JHN.3.16", icon: "heart" },
      { ref: "ROM.8.28", icon: "anchor" },
    ],
  },
  {
    id: "beginning-to-end",
    icon: "book",
    color: "amber",
    collectionColor: "amber",
    title: { es: "De principio a fin", en: "From beginning to end" },
    body: {
      es: "La historia de la Biblia en ocho versos, de Génesis a Apocalipsis. Dibuja una constelación que cruza todo tu universo.",
      en: "The story of the Bible in eight verses, Genesis to Revelation. It draws a constellation across your whole universe.",
    },
    verses: [
      { ref: "GEN.1.1", icon: "sun" },
      { ref: "GEN.12.2", icon: "users" },
      { ref: "DEU.6.5", icon: "heart" },
      { ref: "PSA.119.105", icon: "lightbulb" },
      { ref: "ISA.53.5", icon: "cross" },
      { ref: "JHN.1.14", icon: "house" },
      { ref: "ACT.1.8", icon: "flameSmall" },
      { ref: "REV.21.4", icon: "water" },
    ],
  },
  {
    id: "peace",
    icon: "dove",
    color: "sky",
    collectionColor: "sky",
    title: { es: "Paz en la ansiedad", en: "Peace in anxiety" },
    body: {
      es: "Para tener a la mano cuando la preocupación aprieta.",
      en: "To keep close when worry presses in.",
    },
    verses: [
      { ref: "PSA.56.3", icon: "shield" },
      { ref: "1PE.5.7", icon: "handHeart" },
      { ref: "ISA.41.10", icon: "anchor" },
      { ref: "MAT.11.28", icon: "handPray" },
      { ref: "JHN.14.27", icon: "dove" },
      { ref: "PHP.4.6-PHP.4.7", icon: "shieldCheck" },
    ],
  },
  {
    id: "romans-road",
    icon: "cross",
    color: "crimson",
    collectionColor: "crimson",
    title: { es: "El camino de Romanos", en: "The Romans road" },
    body: {
      es: "El evangelio paso a paso en una sola carta. Ideal para compartir tu fe.",
      en: "The gospel step by step in a single letter. Great for sharing your faith.",
    },
    verses: [
      { ref: "ROM.3.23", icon: "heartCrack" },
      { ref: "ROM.6.23", icon: "gift" },
      { ref: "ROM.5.8", icon: "cross" },
      { ref: "ROM.10.9", icon: "megaphone" },
      { ref: "ROM.10.13", icon: "handPray" },
      { ref: "ROM.5.1", icon: "dove" },
      { ref: "ROM.8.1", icon: "scale" },
    ],
  },
  {
    id: "i-am",
    icon: "crown",
    color: "violet",
    collectionColor: "violet",
    title: { es: "Los siete Yo Soy", en: "The seven I Am" },
    body: {
      es: "Lo que Jesús dijo de sí mismo en el Evangelio de Juan.",
      en: "What Jesus said about himself in the Gospel of John.",
    },
    verses: [
      { ref: "JHN.6.35", icon: "fishLoaves" },
      { ref: "JHN.8.12", icon: "lightbulb" },
      { ref: "JHN.10.9", icon: "door" },
      { ref: "JHN.10.11", icon: "sheep" },
      { ref: "JHN.11.25", icon: "sun" },
      { ref: "JHN.14.6", icon: "keyRound" },
      { ref: "JHN.15.5", icon: "leaf" },
    ],
  },
  {
    id: "psalm-23",
    icon: "sheep",
    color: "indigo",
    collectionColor: "indigo",
    title: { es: "El Salmo 23 completo", en: "All of Psalm 23" },
    body: {
      es: "Un salmo entero, verso por verso.",
      en: "A whole psalm, one verse at a time.",
    },
    verses: [
      { ref: "PSA.23.1", icon: "sheep" },
      { ref: "PSA.23.2", icon: "water" },
      { ref: "PSA.23.3", icon: "refresh" },
      { ref: "PSA.23.4", icon: "mountain" },
      { ref: "PSA.23.5", icon: "crown" },
      { ref: "PSA.23.6", icon: "house" },
    ],
  },
  {
    id: "armor",
    icon: "shield",
    color: "midnight",
    collectionColor: "cyan",
    title: { es: "La armadura de Dios", en: "The armor of God" },
    body: {
      es: "Efesios 6, pieza por pieza.",
      en: "Ephesians 6, piece by piece.",
    },
    verses: [
      { ref: "EPH.6.11", icon: "shieldCheck" },
      { ref: "EPH.6.13", icon: "mountain" },
      { ref: "EPH.6.14", icon: "scale" },
      { ref: "EPH.6.15", icon: "dove" },
      { ref: "EPH.6.16", icon: "shield" },
      { ref: "EPH.6.17", icon: "swords" },
      { ref: "EPH.6.18", icon: "handPray" },
    ],
  },
  {
    id: "wisdom",
    icon: "brain",
    color: "rose",
    collectionColor: "rose",
    title: { es: "Sabiduría para cada día", en: "Wisdom for every day" },
    body: {
      es: "Proverbios y consejos para el trabajo, la familia y las decisiones.",
      en: "Proverbs and counsel for work, family and decisions.",
    },
    verses: [
      { ref: "PRO.3.5-PRO.3.6", icon: "heart" },
      { ref: "PRO.4.23", icon: "lock" },
      { ref: "PRO.15.1", icon: "messageCircle" },
      { ref: "PRO.16.3", icon: "trophy" },
      { ref: "PRO.18.10", icon: "church" },
      { ref: "PRO.27.17", icon: "users" },
      { ref: "JAS.1.5", icon: "graduationCap" },
    ],
  },
];

export function findPath(id: string): VersePath | undefined {
  return PATHS.find((p) => p.id === id);
}

// New verses are released two a day, so starting a path does not drop eight
// unknown verses on the same morning.
export const NEW_PER_DAY = 2;

// The dates for `count` new verses. `taken` holds how many days from today
// each new verse already waiting in the library comes up, so a second path
// queues behind the first instead of doubling the day.
export function releaseDates(count: number, now: Date, taken: readonly number[] = []): Date[] {
  const perDay = new Map<number, number>();
  for (const day of taken) perDay.set(day, (perDay.get(day) ?? 0) + 1);
  const out: Date[] = [];
  for (let day = 0; out.length < count; day++) {
    const free = NEW_PER_DAY - (perDay.get(day) ?? 0);
    for (let i = 0; i < free && out.length < count; i++) {
      const date = new Date(now);
      date.setUTCDate(date.getUTCDate() + day);
      out.push(date);
    }
  }
  return out;
}
