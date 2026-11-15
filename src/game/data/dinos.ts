// Species catalogue. Prices must match public.dino_price() in the database.
export type Diet = "herbivore" | "carnivore";
export type Plan =
  | "raptor"
  | "theropod"
  | "spinosaurid"
  | "ornithomimid"
  | "hadrosaur"
  | "stegosaur"
  | "ceratopsian"
  | "ankylosaur"
  | "psittacosaur"
  | "crocodilian"
  | "sauropod"
  | "prosauropod"
  | "therizinosaur"
  | "pterosaur";

export type Features = {
  sail?: number; // sail height (fraction of body length)
  browHorns?: boolean;
  eyeCrests?: boolean;
  headCrest?: boolean;
  tubeCrest?: boolean;
  hump?: boolean;
  longArms?: boolean;
  feathers?: boolean;
  plates?: boolean;
  frillHorns?: boolean;
  club?: boolean;
  scutes?: boolean;
  beak?: boolean;
  tallNeck?: boolean; // giraffe-like upright neck, taller shoulders
  frillSpikes?: boolean; // spiky frill + single nose horn
  claws?: boolean; // huge scythe hand claws
  pteroCrest?: boolean; // long backward head crest (Pteranodon)
  wingSpan?: number; // half wingspan as a fraction of body length (default 1)
};

export type DinoSpec = {
  id: string;
  name: string;
  diet: Diet;
  price: number;
  plan: Plan;
  length: number; // adult length in meters
  hp: number; // adult max health
  speed: number; // adult walk speed m/s
  sprint: number; // adult sprint speed m/s
  bite: number; // adult attack damage
  swim: number; // swim speed multiplier (1 = normal)
  fly?: number; // adult flight speed m/s — only pterosaurs can fly
  colors: { body: string; belly: string; accent: string };
  features: Features;
  blurb: string;
};

export const DINOS: DinoSpec[] = [
  // ---------- Herbívoros ----------
  { id: "psittacosaurus", name: "Psitacossauro", diet: "herbivore", price: 0, plan: "psittacosaur", length: 2, hp: 120, speed: 4, sprint: 9, bite: 6, swim: 0.6,
    colors: { body: "#9c7a4a", belly: "#e2cfa3", accent: "#6b3f22" }, features: { beak: true }, blurb: "Pequeno, ágil e ótimo para começar." },
  { id: "gallimimus", name: "Galimimus", diet: "herbivore", price: 400, plan: "ornithomimid", length: 6, hp: 220, speed: 6, sprint: 16, bite: 8, swim: 0.6,
    colors: { body: "#b0895a", belly: "#efe2c2", accent: "#7a4a2a" }, features: { feathers: true }, blurb: "O mais veloz da ilha." },
  { id: "parasaurolophus", name: "Parassaurolofo", diet: "herbivore", price: 1200, plan: "hadrosaur", length: 9.5, hp: 600, speed: 4.5, sprint: 11, bite: 14, swim: 0.8,
    colors: { body: "#6f7f4a", belly: "#d9d3a8", accent: "#b5532e" }, features: { tubeCrest: true }, blurb: "Crista tubular e boa resistência." },
  { id: "edmontosaurus", name: "Edmontossauro", diet: "herbivore", price: 1500, plan: "hadrosaur", length: 12, hp: 800, speed: 4.2, sprint: 10, bite: 16, swim: 0.8,
    colors: { body: "#7d6a52", belly: "#d8c7a6", accent: "#4e3b2b" }, features: {}, blurb: "Grande, vive em manadas." },
  { id: "stegosaurus", name: "Estegossauro", diet: "herbivore", price: 2000, plan: "stegosaur", length: 9, hp: 900, speed: 3.4, sprint: 7.5, bite: 34, swim: 0.5,
    colors: { body: "#5f6e45", belly: "#c9c08d", accent: "#c0532c" }, features: { plates: true }, blurb: "Placas nas costas e cauda com espinhos." },
  { id: "deinocheirus", name: "Deinocheirus", diet: "herbivore", price: 2500, plan: "ornithomimid", length: 11, hp: 950, speed: 4, sprint: 9, bite: 26, swim: 0.8,
    colors: { body: "#8a5a3c", belly: "#e3c9a2", accent: "#3e2a1e" }, features: { hump: true, longArms: true, feathers: true }, blurb: "Braços gigantes e corcova." },
  { id: "triceratops", name: "Triceratops", diet: "herbivore", price: 3000, plan: "ceratopsian", length: 9, hp: 1200, speed: 3.6, sprint: 8.5, bite: 42, swim: 0.5,
    colors: { body: "#7a6450", belly: "#cdb894", accent: "#a33a26" }, features: { frillHorns: true }, blurb: "Três chifres e muita vida." },
  { id: "ankylosaurus", name: "Anquilossauro", diet: "herbivore", price: 3000, plan: "ankylosaur", length: 7.5, hp: 1400, speed: 3, sprint: 6.5, bite: 40, swim: 0.4,
    colors: { body: "#6d6047", belly: "#bfae88", accent: "#3b3226" }, features: { club: true }, blurb: "Um tanque blindado com clava." },
  { id: "plateosaurus", name: "Plateossauro", diet: "herbivore", price: 900, plan: "prosauropod", length: 8, hp: 480, speed: 4.4, sprint: 10, bite: 14, swim: 0.7,
    colors: { body: "#8a7a4e", belly: "#e0d3a8", accent: "#5a4a2c" }, features: {}, blurb: "Pescoço longo, anda sobre duas patas." },
  { id: "euskelosaurus", name: "Euskelossauro", diet: "herbivore", price: 1400, plan: "prosauropod", length: 10, hp: 680, speed: 4, sprint: 9, bite: 18, swim: 0.7,
    colors: { body: "#6e5a44", belly: "#d6c4a0", accent: "#9a5632" }, features: { hump: true }, blurb: "Robusto ancestral dos gigantes." },
  { id: "styracosaurus", name: "Estiracossauro", diet: "herbivore", price: 2200, plan: "ceratopsian", length: 5.5, hp: 950, speed: 4, sprint: 9.5, bite: 36, swim: 0.5,
    colors: { body: "#6b5a46", belly: "#cdb894", accent: "#c27a2e" }, features: { frillSpikes: true }, blurb: "Coroa de espinhos e um grande chifre." },
  { id: "therizinosaurus", name: "Terizinossauro", diet: "herbivore", price: 3500, plan: "therizinosaur", length: 10, hp: 1150, speed: 3.8, sprint: 8.5, bite: 58, swim: 0.6,
    colors: { body: "#5e4a3a", belly: "#d9c6a2", accent: "#e8dcc0" }, features: { longArms: true, feathers: true, claws: true, beak: true }, blurb: "Garras de um metro, pacífico mas perigoso." },
  { id: "brachiosaurus", name: "Braquiossauro", diet: "herbivore", price: 6000, plan: "sauropod", length: 22, hp: 2600, speed: 3.4, sprint: 6.5, bite: 55, swim: 0.7,
    colors: { body: "#7a7f66", belly: "#cfcbb0", accent: "#4f5444" }, features: { tallNeck: true }, blurb: "Alcança as copas mais altas." },
  { id: "patagotitan", name: "Patagotitan", diet: "herbivore", price: 8000, plan: "sauropod", length: 31, hp: 3400, speed: 3.2, sprint: 6, bite: 65, swim: 0.7,
    colors: { body: "#8a7560", belly: "#d8c9ac", accent: "#5c4a3a" }, features: {}, blurb: "O maior animal que já andou na Terra." },
  // ---------- Carnívoros ----------
  { id: "velociraptor", name: "Velociraptor", diet: "carnivore", price: 0, plan: "raptor", length: 2, hp: 100, speed: 5, sprint: 12, bite: 10, swim: 0.6,
    colors: { body: "#a0683a", belly: "#e6d2ac", accent: "#3a2a1f" }, features: { feathers: true }, blurb: "Pequeno caçador astuto." },
  { id: "deinonychus", name: "Deinonychus", diet: "carnivore", price: 500, plan: "raptor", length: 3.4, hp: 180, speed: 5, sprint: 12.5, bite: 16, swim: 0.6,
    colors: { body: "#4f5d6b", belly: "#c9ccc4", accent: "#c4572b" }, features: { feathers: true }, blurb: "Garras curvas e muita agilidade." },
  { id: "utahraptor", name: "Utahraptor", diet: "carnivore", price: 1200, plan: "raptor", length: 6, hp: 380, speed: 5, sprint: 12, bite: 28, swim: 0.7,
    colors: { body: "#6b4a2f", belly: "#d8c3a0", accent: "#e0b04a" }, features: { feathers: true }, blurb: "O maior dos raptores." },
  { id: "irritator", name: "Irritator", diet: "carnivore", price: 1300, plan: "spinosaurid", length: 7, hp: 450, speed: 4.6, sprint: 10.5, bite: 30, swim: 1.6,
    colors: { body: "#5c6b56", belly: "#d4cfaa", accent: "#c66a2b" }, features: { headCrest: true, sail: 0.025 }, blurb: "Pescador com crista na cabeça." },
  { id: "suchomimus", name: "Suchomimus", diet: "carnivore", price: 2000, plan: "spinosaurid", length: 10, hp: 700, speed: 4.5, sprint: 10, bite: 42, swim: 1.6,
    colors: { body: "#76653f", belly: "#dccfa6", accent: "#2f4a3a" }, features: { sail: 0.04 }, blurb: "Focinho de crocodilo, ótimo nadador." },
  { id: "baryonyx", name: "Barionix", diet: "carnivore", price: 2000, plan: "spinosaurid", length: 9, hp: 680, speed: 4.6, sprint: 10.5, bite: 44, swim: 1.6,
    colors: { body: "#4f5a3f", belly: "#c8c49a", accent: "#8c3b25" }, features: { sail: 0.015 }, blurb: "Grande garra e mandíbula longa." },
  { id: "carnotaurus", name: "Carnotauro", diet: "carnivore", price: 2200, plan: "theropod", length: 8, hp: 650, speed: 5.5, sprint: 14, bite: 48, swim: 0.7,
    colors: { body: "#8f3b2a", belly: "#d9b496", accent: "#2a1a14" }, features: { browHorns: true }, blurb: "Chifres de touro e pernas velozes." },
  { id: "allosaurus", name: "Allossauro", diet: "carnivore", price: 3000, plan: "theropod", length: 9.5, hp: 900, speed: 5, sprint: 11.5, bite: 60, swim: 0.7,
    colors: { body: "#7c6a4c", belly: "#e0cfa6", accent: "#a9472a" }, features: { eyeCrests: true }, blurb: "Predador alfa do Jurássico." },
  { id: "sarcosuchus", name: "Sarcosuchus", diet: "carnivore", price: 3200, plan: "crocodilian", length: 11, hp: 1100, speed: 3, sprint: 7, bite: 70, swim: 2.4,
    colors: { body: "#46503a", belly: "#b8b48a", accent: "#2a2f22" }, features: { scutes: true }, blurb: "Supercrocodilo dos rios." },
  { id: "deinosuchus", name: "Deinosuchus", diet: "carnivore", price: 3500, plan: "crocodilian", length: 11, hp: 1150, speed: 3, sprint: 7, bite: 74, swim: 2.4,
    colors: { body: "#3c4434", belly: "#a9a882", accent: "#1f241a" }, features: { scutes: true }, blurb: "Terror das costas e pântanos." },
  { id: "spinosaurus", name: "Espinossauro", diet: "carnivore", price: 5000, plan: "spinosaurid", length: 15, hp: 1600, speed: 4.4, sprint: 9.5, bite: 85, swim: 2,
    colors: { body: "#5a5a48", belly: "#d1c7a0", accent: "#b23c26" }, features: { sail: 0.12 }, blurb: "O gigante semiaquático com vela." },
  // ---------- Voadores (carnívoros) ----------
  { id: "pteranodon", name: "Pteranodonte", diet: "carnivore", price: 1800, plan: "pterosaur", length: 3, hp: 260, speed: 2.5, sprint: 5, bite: 18, swim: 0.8, fly: 18,
    colors: { body: "#c9b48e", belly: "#efe4cc", accent: "#b2452a" }, features: { pteroCrest: true, wingSpan: 1.05 }, blurb: "Plana sobre o mar e mergulha atrás de peixes." },
  { id: "quetzalcoatlus", name: "Quetzalcoatlus", diet: "carnivore", price: 4000, plan: "pterosaur", length: 6, hp: 900, speed: 4, sprint: 8, bite: 45, swim: 0.6, fly: 16,
    colors: { body: "#8f8a7a", belly: "#ddd5c0", accent: "#c4622e" }, features: { tallNeck: true, wingSpan: 0.9 }, blurb: "Um gigante dos céus, alto como uma girafa." },
];

export const DINO_BY_ID: Record<string, DinoSpec> = Object.fromEntries(DINOS.map((d) => [d.id, d]));
export const HERBIVORES = DINOS.filter((d) => d.diet === "herbivore");
export const CARNIVORES = DINOS.filter((d) => d.diet === "carnivore");
export const FLYERS = DINOS.filter((d) => !!d.fly);
export const canFly = (d: DinoSpec) => !!d.fly;
export const STARTER_DINOS = DINOS.filter((d) => d.price === 0).map((d) => d.id);
