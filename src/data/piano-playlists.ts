export type PianoCategory = "classical" | "modern";

export interface PianoPiece {
  id: string;
  title: string;
  composer: string;
  era: string;
  category: PianoCategory;
  mood: string;
  note: string;
  youtubeSearchUrl: string;
  spotifySearchUrl: string;
  imslpUrl?: string;
}

const youtubeSearch = (query: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

const spotifySearch = (query: string) =>
  `https://open.spotify.com/search/${encodeURIComponent(query)}`;

export const PIANO_PIECES: PianoPiece[] = [
  // Classical Piano
  {
    id: "debussy-clair-de-lune",
    title: "Clair de Lune (Suite bergamasque, L. 75)",
    composer: "Claude Debussy",
    era: "1890 / 1905 · Impressionist",
    category: "classical",
    mood: "Luminous & unhurried",
    note: "Space between notes carries as much weight as the melody itself—an evening stillness rendered in sound.",
    youtubeSearchUrl: youtubeSearch("Claude Debussy Clair de Lune solo piano"),
    spotifySearchUrl: spotifySearch("Debussy Clair de Lune"),
    imslpUrl: "https://imslp.org/wiki/Suite_bergamasque_(Debussy,_Claude)",
  },
  {
    id: "satie-gymnopedie-1",
    title: "Gymnopédie No. 1",
    composer: "Erik Satie",
    era: "1888 · French Modern / Classical",
    category: "classical",
    mood: "Sparse & meditative",
    note: "A gentle, repeating harmonic cradle that refuses urgency and invites quiet attention.",
    youtubeSearchUrl: youtubeSearch("Erik Satie Gymnopedie No 1 piano"),
    spotifySearchUrl: spotifySearch("Erik Satie Gymnopedie No 1"),
    imslpUrl: "https://imslp.org/wiki/3_Gymnop%C3%A9dies_(Satie,_Erik)",
  },
  {
    id: "bach-goldberg-aria",
    title: "Goldberg Variations, BWV 988 — Aria",
    composer: "Johann Sebastian Bach",
    era: "1741 · Baroque",
    category: "classical",
    mood: "Ordered & serene",
    note: "The opening Aria states the ground cleanly—thirty variations will unfold from it and return to this same quiet.",
    youtubeSearchUrl: youtubeSearch("Bach Goldberg Variations BWV 988 Aria Glenn Gould"),
    spotifySearchUrl: spotifySearch("Bach Goldberg Variations Aria"),
    imslpUrl: "https://imslp.org/wiki/Goldberg-Variationen,_BWV_988_(Bach,_Johann_Sebastian)",
  },
  {
    id: "chopin-nocturne-op9-no2",
    title: "Nocturne in E-flat major, Op. 9, No. 2",
    composer: "Frédéric Chopin",
    era: "1832 · Romantic",
    category: "classical",
    mood: "Intimate & singing",
    note: "A lyrical line that breathes like spoken reflection, unforced and deeply human.",
    youtubeSearchUrl: youtubeSearch("Chopin Nocturne Op 9 No 2 Arthur Rubinstein"),
    spotifySearchUrl: spotifySearch("Chopin Nocturne Op 9 No 2"),
    imslpUrl: "https://imslp.org/wiki/Nocturnes,_Op.9_(Chopin,_Fr%C3%A9d%C3%A9ric)",
  },
  {
    id: "beethoven-moonlight-1",
    title: "Piano Sonata No. 14, Op. 27 No. 2 — I. Adagio sostenuto",
    composer: "Ludwig van Beethoven",
    era: "1801 · Classical / Early Romantic",
    category: "classical",
    mood: "Contemplative & grounded",
    note: "Steady triplet pulses beneath a sparse melody—looking steadily without turning away.",
    youtubeSearchUrl: youtubeSearch("Beethoven Moonlight Sonata 1st movement solo piano"),
    spotifySearchUrl: spotifySearch("Beethoven Sonata No 14 Adagio sostenuto"),
    imslpUrl: "https://imslp.org/wiki/Piano_Sonata_No.14,_Op.27_No.2_(Beethoven,_Ludwig_van)",
  },

  // Modern Piano
  {
    id: "frahm-ambre",
    title: "Ambre",
    composer: "Nils Frahm",
    era: "2009 · Contemporary / Felt Piano",
    category: "modern",
    mood: "Warm & close-mic’d",
    note: "Played on a felt-muted upright piano where the mechanics of hammers and breath remain audible.",
    youtubeSearchUrl: youtubeSearch("Nils Frahm Ambre official"),
    spotifySearchUrl: spotifySearch("Nils Frahm Ambre"),
  },
  {
    id: "einaudi-nuvole-bianche",
    title: "Nuvole Bianche",
    composer: "Ludovico Einaudi",
    era: "2004 · Contemporary Minimalist",
    category: "modern",
    mood: "Flowing & open",
    note: "Simple motifs drifting like cloud formations—gradually gathering depth without complexity.",
    youtubeSearchUrl: youtubeSearch("Ludovico Einaudi Nuvole Bianche official"),
    spotifySearchUrl: spotifySearch("Ludovico Einaudi Nuvole Bianche"),
  },
  {
    id: "olafur-arnalds-saman",
    title: "Saman",
    composer: "Ólafur Arnalds",
    era: "2018 · Neoclassical",
    category: "modern",
    mood: "Tender & reflective",
    note: "Bare piano phrasing that lingers in resonance, leaving room for silence after every phrase.",
    youtubeSearchUrl: youtubeSearch("Olafur Arnalds Saman official"),
    spotifySearchUrl: spotifySearch("Olafur Arnalds Saman"),
  },
  {
    id: "sakamoto-aqua",
    title: "Aqua",
    composer: "Ryuichi Sakamoto",
    era: "1999 · Modern Solo Piano",
    category: "modern",
    mood: "Clear & translucent",
    note: "Delicate chords falling like drops of water, carrying stillness without ornament.",
    youtubeSearchUrl: youtubeSearch("Ryuichi Sakamoto Aqua solo piano"),
    spotifySearchUrl: spotifySearch("Ryuichi Sakamoto Aqua"),
  },
  {
    id: "richter-written-on-the-sky",
    title: "Written on the Sky",
    composer: "Max Richter",
    era: "2004 · Post-Minimalist",
    category: "modern",
    mood: "Quiet & suspended",
    note: "Minimal harmonic movement that slows down the sense of time for unhurried reading.",
    youtubeSearchUrl: youtubeSearch("Max Richter Written on the Sky"),
    spotifySearchUrl: spotifySearch("Max Richter Written on the Sky"),
  },
];
