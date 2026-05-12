/*
  Plant Care App (Vanilla JS)

  Features:
  - Add plants (name + watering interval in days)
  - Show last watered + next watering date
  - "Watered today" button updates last watered date
  - Data saved locally in localStorage
  - Registers a service worker for offline support
*/

const STORAGE_KEY = "plantCare.plants";
const RECOVERY_LOG_KEY = "plantCare.recoveryLog";
const RECOVERY_PLANT_ID = "schefflera_recovery";
const PLANT_LOGS_KEY = "plantCare.plantLogsV2";

// Backend base URL (local dev).
// Keep this in the frontend (safe), but never store API keys here.
const AI_BACKEND_URL = "http://localhost:3001";
// v2 UX requirement: do not use real AI credits yet.
// Keep backend wiring in place, but default to mock output.
const USE_BACKEND_AI = false;

/*
  V2 Data model: PlantLogEntry

  {
    id: string,
    plantId: string,
    date: "YYYY-MM-DD",
    photoDataUrl: string | null,
    soilMoisture: "dry" | "slightly_dry" | "moist" | "wet",
    lightExposure: "low" | "medium" | "bright_indirect" | "direct_sun",
    leafCondition: "happy" | "ok" | "droopy" | "spots" | "yellowing",
    wateringGiven: boolean,
    waterAmountMl: number,
    userNotes: string,
    aiSummary: string,
    aiHealthScore: number,
    aiChangeSinceLastPhoto: string,
    aiJournalStory: string
  }
*/

async function callPlantJournalAI(plant, entry, previousEntry) {
  /*
    Calls the local backend:
      POST http://localhost:3001/api/plant-journal

    If the backend is not running or the request fails,
    we return a friendly mock result so the app still works.
  */

  const mock = {
    healthScore: 72,
    changeSinceLastPhoto: previousEntry ? "Small week-to-week changes." : "Baseline entry created.",
    journalStory: `Marty’s Journal: Today we checked ${plant?.name ?? "your plant"}. Small steps, steady growth.`,
    careAdvice: "Keep it simple: check the soil before watering, and aim for stable light.",
    warningSigns: [],
    nextAction: "Check again in a few days and look for new growth.",
  };

  if (!USE_BACKEND_AI) return mock;

  try {
    const res = await fetch(`${AI_BACKEND_URL}/api/plant-journal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plant, entry, previousEntry }),
    });

    if (!res.ok) return mock;
    const data = await res.json();

    return {
      healthScore: Number.isFinite(Number(data.healthScore)) ? Number(data.healthScore) : mock.healthScore,
      changeSinceLastPhoto: data.changeSinceLastPhoto || mock.changeSinceLastPhoto,
      journalStory: data.journalStory || mock.journalStory,
      careAdvice: data.careAdvice || mock.careAdvice,
      warningSigns: Array.isArray(data.warningSigns) ? data.warningSigns.map(String) : mock.warningSigns,
      nextAction: data.nextAction || mock.nextAction,
    };
  } catch {
    return mock;
  }
}

// "Today’s Plant Tip" rotates based on the day of the month.
const DAILY_TIPS = [
  "Most plants prefer consistency over perfection.",
  "If you are unsure whether to water, wait one more day.",
  "Bright indirect light usually means close to a window, but out of harsh direct sun.",
  "Yellow leaves are a signal, not a diagnosis.",
  "A recovery plant needs stability more than extra care.",
  "Dusty leaves absorb less light. Wipe large leaves gently every few weeks.",
  "Winter watering should usually be lighter than summer watering.",
  "New growth is the best sign that your care routine is working.",
  "Root rot often starts when water stays trapped in the pot.",
  "Plants usually recover slowly. Weekly photos are better than daily judgement.",
  "Do not fertilize a stressed plant immediately.",
  "A pot with drainage is safer than a beautiful closed pot.",
  "Calatheas prefer stable humidity and gentle light.",
  "Ficus plants dislike sudden moves.",
  "Epipremnum plants often prefer climbing or hanging space.",
  "If a plant looks sad, check light + soil before changing everything else.",
  "One crispy leaf is feedback, not failure.",
];

/*
  Default plant data (your provided JSON).
  We store it in localStorage on first run if there is no data yet.
*/
const DEFAULT_PLANTS = [
  {
    id: "schefflera_healthy",
    name: "Schefflera",
    species: "Schefflera arboricola",
    nickname: "Umbrella Plant",
    status: "healthy",
    wateringIntervalDays: 7,
    waterAmountMl: 250,
    soilCheck: "Let the top layer of soil dry before watering.",
    light: "Bright indirect light",
    careSummary:
      "Let the top layer of soil dry before watering. Avoid standing water. Rotate regularly for even growth.",
    repottingAdvice:
      "Repot every 1–2 years, preferably in spring, or when roots start circling the pot.",
    lastWatered: null,
    lastChecked: null,
    notes:
      "Healthy baseline plant. Good reference for the recovery challenge.",

    // Plant Library fields
    origin:
      "Native to Taiwan and Hainan, and commonly associated with tropical and subtropical parts of East and Southeast Asia.",
    nativeRegion: "Taiwan, Hainan and surrounding warm Asian regions.",
    funFact:
      "The nickname Umbrella Plant comes from the leaflets that spread out like a tiny umbrella.",
    difficultyLevel: "Easy",
    commonMistakes: [
      "Watering too often",
      "Letting the plant stand in water",
      "Keeping it in a dark corner for too long",
    ],
    signsOfTrouble: [
      "Yellow leaves can indicate too much water",
      "Drooping leaves can indicate either thirst or root stress",
      "Leggy growth usually means too little light",
    ],
    seasonalCare:
      "In spring and summer it can grow faster and may need slightly more water. In autumn and winter growth slows down, so water less often.",
    personality: "Reliable, forgiving and slightly dramatic when ignored.",
    popularity:
      "Popular in homes and offices because it is tolerant, glossy and grows into a nice indoor tree shape.",
    plantStory:
      "This is the calm baseline plant in the collection. Use it as the reference point for the recovery challenge.",
  },
  {
    id: "schefflera_recovery",
    name: "Schefflera Recovery",
    species: "Schefflera arboricola",
    nickname: "Umbrella Plant",
    status: "recovery",
    wateringIntervalDays: 10,
    waterAmountMl: 150,
    soilCheck: "Check soil moisture before watering. Avoid overwatering.",
    light: "Bright indirect light",
    careSummary:
      "This plant is stressed and has lost many leaves. Check soil moisture before watering. Avoid overwatering and keep it in stable bright indirect light.",
    repottingAdvice:
      "Only repot if the soil smells bad, stays wet too long, or roots look damaged. Otherwise avoid extra stress.",
    lastWatered: null,
    lastChecked: null,
    notes: "Recovery challenge plant. Track progress weekly with photos.",

    // Plant Library fields
    origin: "Same species as the healthy Schefflera, but currently in recovery mode.",
    nativeRegion: "Taiwan, Hainan and surrounding warm Asian regions.",
    funFact:
      "Schefflera can often recover from heavy leaf loss if the roots and main stem are still healthy.",
    difficultyLevel: "Medium during recovery",
    commonMistakes: [
      "Trying to fix the plant by watering more",
      "Repotting too aggressively while it is already stressed",
      "Moving it around every few days",
    ],
    signsOfTrouble: [
      "Soft or black stems can indicate rot",
      "Constantly wet soil is risky",
      "No new growth after several weeks means conditions may still be wrong",
    ],
    seasonalCare:
      "Recovery is easiest in the brighter growing season. In winter, focus on stability rather than fast growth.",
    personality: "The comeback kid. Needs patience, not panic.",
    popularity:
      "Schefflera is common as an indoor plant, but this specific one is now the star of the recovery challenge.",
    plantStory:
      "This plant is the app’s main recovery challenge. Track weekly photos, avoid overwatering and look for small signs of new growth.",
  },
  {
    id: "calathea",
    name: "Calathea",
    species: "Calathea / Goeppertia",
    nickname: "Prayer Plant",
    status: "healthy",
    wateringIntervalDays: 5,
    waterAmountMl: 200,
    soilCheck: "Keep soil lightly moist, but not soggy.",
    light: "Medium to bright indirect light",
    careSummary:
      "Keep soil lightly moist, but not soggy. Likes higher humidity. Avoid direct sun and preferably use filtered or low-lime water.",
    repottingAdvice:
      "Repot every 1–2 years in spring when roots fill the pot.",
    lastWatered: null,
    lastChecked: null,
    notes:
      "Sensitive plant. Brown leaf edges often indicate dry air, tap water sensitivity, or inconsistent watering.",

    // Plant Library fields
    origin:
      "Native to tropical regions of Central and South America, especially rainforest-like environments.",
    nativeRegion: "Tropical Americas.",
    funFact:
      "Calatheas are often called Prayer Plants because many varieties move their leaves up and down with the day-night rhythm.",
    difficultyLevel: "Medium to hard",
    commonMistakes: [
      "Using very hard tap water",
      "Letting the soil dry out completely",
      "Putting it in direct sun",
      "Keeping it near heating or cold drafts",
    ],
    signsOfTrouble: [
      "Brown crispy edges often mean dry air, mineral-heavy water or inconsistent watering",
      "Curled leaves can indicate thirst or low humidity",
      "Faded leaves can mean too much direct light",
    ],
    seasonalCare:
      "Keep humidity stable year-round. In winter, avoid placing it near radiators and reduce watering slightly if growth slows.",
    personality: "Beautiful, sensitive and a little high-maintenance.",
    popularity:
      "Popular in Europe and North America as a decorative statement plant because of its patterned leaves and deep purple undersides.",
    plantStory:
      "This is the diva of the collection. It rewards consistent care but complains quickly when humidity, water or light are off.",
  },
  {
    id: "ficus_audrey",
    name: "Ficus Audrey",
    species: "Ficus benghalensis",
    nickname: "Banyan Fig",
    status: "healthy",
    wateringIntervalDays: 7,
    waterAmountMl: 400,
    soilCheck: "Water when the top few centimeters of soil are dry.",
    light: "Bright indirect light",
    careSummary:
      "Water when the top few centimeters of soil are dry. Needs a stable spot with plenty of indirect light. Avoid cold drafts and overwatering.",
    repottingAdvice:
      "Repot every 1–2 years in spring, or when growth slows and roots become crowded.",
    lastWatered: null,
    lastChecked: null,
    notes: "Large upright plant. Rotate occasionally so it grows evenly.",

    // Plant Library fields
    origin:
      "Ficus benghalensis is native to parts of South Asia and is related to the banyan tree.",
    nativeRegion: "India and wider South Asia.",
    funFact:
      "In nature, banyan trees can become enormous and create aerial roots that grow down into the ground.",
    difficultyLevel: "Medium",
    commonMistakes: [
      "Moving it too often",
      "Overwatering",
      "Placing it in a cold or drafty spot",
      "Not giving it enough bright indirect light",
    ],
    signsOfTrouble: [
      "Leaf drop often happens after stress, moving or inconsistent watering",
      "Yellowing leaves can indicate overwatering",
      "Slow growth can mean too little light",
    ],
    seasonalCare:
      "Give more water during active growth in spring and summer. In winter, water less and avoid cold drafts.",
    personality: "Elegant, calm and slightly stubborn about change.",
    popularity:
      "Popular as a modern interior plant because it gives a tree-like look without being as famously dramatic as the Fiddle Leaf Fig.",
    plantStory:
      "This is the tall statement plant in the collection. The goal is steady, balanced growth and a stable routine.",
  },
  {
    id: "epipremnum_marble_planet",
    name: "Epipremnum Marble Planet",
    species: "Epipremnum pinnatum / Marble Planet",
    nickname: "Marble Planet",
    status: "needs_attention",
    wateringIntervalDays: 7,
    waterAmountMl: 150,
    soilCheck: "Let the top layer of soil dry slightly before watering.",
    light: "Bright indirect light",
    careSummary:
      "Let the top layer of soil dry slightly before watering. Avoid keeping the hanging pot constantly wet. Remove dead or brown leaves.",
    repottingAdvice:
      "Repot if roots are crowded or soil stays wet for too long. Use a light, well-draining potting mix.",
    lastWatered: null,
    lastChecked: null,
    notes:
      "Some browning and yellowing visible. Monitor closely for overwatering, low light, or root stress.",

    // Plant Library fields
    origin:
      "Epipremnum pinnatum is native to tropical China, Southeast Asia and Pacific islands. Marble Planet is a cultivated ornamental variety.",
    nativeRegion: "Tropical Asia and Pacific regions.",
    funFact:
      "Epipremnum plants are climbing aroids. In nature they often climb trees using aerial roots.",
    difficultyLevel: "Easy to medium",
    commonMistakes: [
      "Keeping the soil constantly wet",
      "Too little light for variegated or patterned leaves",
      "Ignoring yellowing leaves",
    ],
    signsOfTrouble: [
      "Yellow leaves can mean overwatering or root stress",
      "Brown patches can indicate damage, rot, low humidity or inconsistent care",
      "Drooping leaves can mean watering issues",
    ],
    seasonalCare:
      "Growth slows in winter. Water less often and keep it in bright indirect light to maintain strong leaves.",
    personality: "Adventurous, leafy and quietly resilient.",
    popularity:
      "Epipremnum varieties are popular worldwide because they are decorative, forgiving and work well as hanging or climbing plants.",
    plantStory:
      "This plant is a good second challenge: clean up damaged leaves, stabilize watering and watch for fresh new growth.",
  },
];

// ---------- Utilities (small, beginner-friendly helpers) ----------

function todayLocalISODate() {
  // Returns "YYYY-MM-DD" in the user's local timezone.
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseISODate(isoDate) {
  // Parse "YYYY-MM-DD" as local time (avoids timezone surprises).
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatISODate(isoDate) {
  if (!isoDate) return "—";
  const d = parseISODate(isoDate);
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}

function addDaysISO(isoDate, daysToAdd) {
  const d = parseISODate(isoDate);
  d.setDate(d.getDate() + daysToAdd);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function daysUntil(isoDate) {
  // Returns integer days from today to isoDate (negative means overdue).
  const today = parseISODate(todayLocalISODate());
  const target = parseISODate(isoDate);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((target - today) / msPerDay);
}

function daysSince(isoDate) {
  const today = parseISODate(todayLocalISODate());
  const prev = parseISODate(isoDate);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((today - prev) / msPerDay);
}

function plantImageForId(plantId) {
  // Small mapping so each plant is easy to recognize.
  // These are real photos stored in assets/photos/.
  // Use relative URLs so it works on localhost and in subfolders.
  const map = {
    schefflera_healthy: "assets/photos/schefflera.png",
    schefflera_recovery: "assets/photos/schefflera-recovery.png",
    calathea: "assets/photos/calathea.png",
    ficus_audrey: "assets/photos/ficus-audrey.png",
    epipremnum_marble_planet: "assets/photos/epipremnum.png",
  };
  return map[String(plantId)] || "assets/photos/schefflera.png";
}

function recoveryHeroImage(entries) {
  // Dedicated image function for the Recovery Challenge section only.
  // - If there is a latest journal photo, show it.
  // - Otherwise, show the default recovery photo.
  if (Array.isArray(entries) && entries.length > 0) {
    const latest = entries[0];
    if (latest && latest.photoDataUrl) return String(latest.photoDataUrl);
  }
  return "assets/photos/schefflera-recovery.png";
}

// ---------- localStorage ----------

function loadPlants() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePlants(plants) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plants));
    return true;
  } catch {
    showToast("Storage is full. Try exporting a backup and removing old photos.");
    return false;
  }
}

// ---------- Plant logs (v2-ready grow journal) ----------

function loadPlantLogs() {
  try {
    const raw = localStorage.getItem(PLANT_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePlantLogs(logs) {
  try {
    localStorage.setItem(PLANT_LOGS_KEY, JSON.stringify(logs));
    return true;
  } catch {
    showToast("Storage is full. Try exporting a backup and removing old photos.");
    return false;
  }
}

function getLogsForPlant(plantId) {
  const logs = loadPlantLogs();
  return logs
    .filter((l) => String(l.plantId) === String(plantId))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function getLatestLogForPlant(plantId) {
  return getLogsForPlant(plantId)[0] ?? null;
}

function calculatePlantScore(plant, logs) {
  // Simple, non-scary score. It’s not a medical diagnosis—just a friendly indicator.
  // v2 can replace this with AI + more signals.
  const latest = logs[0];
  let score = 70;

  if (!latest) return score;

  const soil = String(latest.soilMoisture || "");
  const leaf = String(latest.leafCondition || "");

  // Moisture signals (support old + new values)
  if (soil === "wet") score -= 10;
  if (soil === "dry") score -= 6;
  if (soil === "slightly_dry") score -= 2; // legacy
  if (soil === "slightly_moist") score += 2;
  if (soil === "moist") score += 4;

  // Leaf condition (support old + new values)
  if (leaf === "happy") score += 8; // legacy
  if (leaf === "ok") score += 2; // legacy
  if (leaf === "healthy") score += 6;
  if (leaf === "new_growth") score += 8;
  if (leaf === "droopy") score -= 6; // legacy
  if (leaf === "drooping") score -= 6;
  if (leaf === "yellowing") score -= 10;
  if (leaf === "spots") score -= 8; // legacy
  if (leaf === "brown_edges") score -= 7;
  if (leaf === "pests_suspected") score -= 12;

  // Stability bonus: checked recently
  const days = latest.date ? daysSince(latest.date) : 999;
  if (days <= 7) score += 4;

  // Clamp 0..100
  return Math.max(0, Math.min(100, Math.round(score)));
}

function moodFromScore(score) {
  if (!Number.isFinite(Number(score))) return { label: "Not scored yet", tone: "unknown" };
  const s = Number(score);
  if (s >= 85) return { label: "Thriving", tone: "good" };
  if (s >= 70) return { label: "Happy", tone: "good" };
  if (s >= 50) return { label: "Needs care", tone: "warn" };
  if (s >= 30) return { label: "Recovering", tone: "warn" };
  return { label: "Critical", tone: "bad" };
}

function moodClassFromScore(score) {
  if (!Number.isFinite(Number(score))) return "mood-unknown";
  const s = Number(score);
  if (s >= 85) return "mood-thriving";
  if (s >= 70) return "mood-happy";
  if (s >= 50) return "mood-needs-care";
  if (s >= 30) return "mood-recovering";
  return "mood-critical";
}

function computeAvatarGameState(plant, logs) {
  // "Game-like" but gentle: purely local and based on the last few logs.
  // This never blocks core functionality — it only affects visuals.
  const latestScore = logs.length ? calculatePlantScore(plant, logs) : null;
  const prevScore = logs.length > 1 ? calculatePlantScore(plant, logs.slice(1)) : null;

  const trend =
    latestScore === null || prevScore === null
      ? "unknown"
      : latestScore >= prevScore + 6
        ? "up"
        : latestScore <= prevScore - 6
          ? "down"
          : "flat";

  // Improvement-based: reward steady week-to-week progress, not just high scores.
  // We'll look at up to the last 4 scores and count consecutive improvements.
  const scores = logs
    .slice(0, 4)
    .map((l, idx) => {
      const s = Number(l?.aiHealthScore);
      if (Number.isFinite(s) && s > 0) return s;
      const prefix = logs.slice(idx);
      return prefix.length ? calculatePlantScore(plant, prefix) : null;
    })
    .filter((s) => Number.isFinite(Number(s)))
    .map((s) => Number(s));

  let improvementStreak = 0;
  for (let i = 0; i < scores.length - 1; i += 1) {
    const now = scores[i];
    const prev = scores[i + 1];
    if (now >= prev + 2) improvementStreak += 1;
    else break;
  }

  const moodClass = moodClassFromScore(latestScore);

  // Unlocks
  const unlockNewLeaf =
    (moodClass === "mood-recovering" || moodClass === "mood-critical") &&
    (trend === "up" || improvementStreak >= 1);

  // Glow when you improve consistently; sparkles when you improve a lot (or you're thriving).
  const unlockGlow = improvementStreak >= 2 || moodClass === "mood-thriving";
  const unlockSparkles = improvementStreak >= 3 || moodClass === "mood-thriving";

  return {
    score: latestScore,
    prevScore,
    moodClass,
    trend,
    improvementStreak,
    unlockNewLeaf,
    unlockSparkles,
    unlockGlow,
  };
}

function generateAvatarPrompt(plant, latestLog) {
  const mood = moodFromScore(latestLog?.aiHealthScore ?? null)?.label ?? "cozy";
  const plantName = plant?.name ?? "houseplant";
  const species = plant?.species ? ` (${plant.species})` : "";
  const traits =
    String(plant?.id) === RECOVERY_PLANT_ID
      ? "a recovering Schefflera with one hopeful new leaf, small and tired but determined"
      : "a cute cozy anime-inspired botanical doodle version of this plant";

  return `Create a cute cozy anime-inspired plant avatar of ${plantName}${species}: ${traits}. Soft pastel colors, simple shapes, gentle expression, transparent background. Mood: ${mood}. No copyrighted characters.`;
}

function avatarForPlant(plantId) {
  // Avatar Pack mapping (see `frontend/plant_avatar_pack/README.md`).
  // Expected location:
  //   frontend/assets/avatars/
  const map = {
    schefflera_healthy: "assets/avatars/schefflera-happy.png",
    schefflera_recovery: "assets/avatars/schefflera-recovery.png",
    calathea: "assets/avatars/calathea-happy.png",
    ficus_audrey: "assets/avatars/ficus-audrey-happy.png",
    epipremnum_marble_planet: "assets/avatars/epipremnum-happy.png",
  };
  return map[String(plantId)] || null;
}

function renderPlantAvatarFallbackSvg(plant) {
  // Fallback only (in case avatar pack files are missing).
  // Keeps the UI usable while you add the avatar pack images.
  const id = String(plant?.id || "");

  const leaf =
    id === "calathea"
      ? "rgba(111, 88, 196, 0.85)"
      : id === "schefflera_recovery"
        ? "rgba(39, 162, 82, 0.70)"
        : "rgba(31, 122, 62, 0.90)";

  return `
    <svg class="avatarSvg" viewBox="0 0 140 140" role="img" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="potGradFallback" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="rgba(255,255,255,0.92)"/>
          <stop offset="1" stop-color="rgba(255,255,255,0.55)"/>
        </linearGradient>
      </defs>
      <g class="avatarBody anim-avatarBreathe">
        <path d="M70 82c0-18 0-30 0-44" stroke="rgba(20,83,45,0.55)" stroke-width="7" stroke-linecap="round" />
        <g class="leafCluster anim-leafSway">
          <path d="M54 56c6-12 18-18 28-10-2 14-16 26-28 20-4-3-4-6 0-10z" fill="${leaf}" opacity="0.95"/>
          <path d="M78 48c10-8 22-2 24 12-10 10-28 12-34-1 2-5 5-8 10-11z" fill="${leaf}" opacity="0.85"/>
        </g>
        <g class="potGroup">
          <path d="M44 88c0-6 6-10 26-10s26 4 26 10l-5 28c-1 7-7 12-21 12s-20-5-21-12l-5-28z"
            fill="url(#potGradFallback)" stroke="rgba(15,23,42,0.10)" stroke-width="1.2" />
        </g>
      </g>
    </svg>
  `;
}

function renderPlantAvatar(plant, gameState) {
  const id = String(plant?.id || "");
  const type =
    id === "schefflera_healthy"
      ? "avatarSchefflera"
      : id === "schefflera_recovery"
        ? "avatarScheffleraRecovery"
        : id === "calathea"
          ? "avatarCalathea"
          : id === "ficus_audrey"
            ? "avatarFicus"
            : id === "epipremnum_marble_planet"
              ? "avatarEpipremnum"
              : "avatarGeneric";

  const moodClass = gameState?.moodClass || "mood-unknown";
  const trendClass =
    gameState?.trend === "up"
      ? "trend-up"
      : gameState?.trend === "down"
        ? "trend-down"
        : gameState?.trend === "flat"
          ? "trend-flat"
          : "trend-unknown";

  const sparkleClass = gameState?.unlockSparkles ? "unlock-sparkles" : "";
  const glowClass = gameState?.unlockGlow ? "unlock-glow" : "";
  const newLeafClass = gameState?.unlockNewLeaf ? "unlock-new-leaf" : "";

  const src = avatarForPlant(id);

  return `
    <div class="avatar ${type} ${moodClass} ${trendClass} ${sparkleClass} ${glowClass} ${newLeafClass}" aria-hidden="true">
      ${
        src
          ? `<img class="plantAvatarImg" src="${src}" alt="" loading="lazy" decoding="async" />`
          : renderPlantAvatarFallbackSvg(plant)
      }
    </div>
  `;
}

async function addPlantLogEntry(entry) {
  const logs = loadPlantLogs();
  const id = String(Date.now());

  const normalized = {
    id,
    plantId: String(entry.plantId),
    date: entry.date || todayLocalISODate(),
    photoDataUrl: entry.photoDataUrl || null,
    soilMoisture: entry.soilMoisture || "moist",
    lightExposure: entry.lightExposure || "medium",
    leafCondition: entry.leafCondition || "healthy",
    wateringGiven: Boolean(entry.wateringGiven),
    waterAmountMl: Number.isFinite(Number(entry.waterAmountMl)) ? Number(entry.waterAmountMl) : 0,
    userNotes: entry.userNotes ? String(entry.userNotes) : "",

    // AI fields (mock for now)
    aiSummary: "",
    aiHealthScore: 0,
    aiChangeSinceLastPhoto: "",
    aiJournalStory: "",
    aiCareAdvice: "",
    aiWarningSigns: [],
    aiNextAction: "",
  };

  const plant = loadPlants().find((p) => p.id === normalized.plantId);
  const previous = getLatestLogForPlant(normalized.plantId);

  // Non-AI placeholder story (local)
  const wateringText = normalized.wateringGiven
    ? `${normalized.waterAmountMl || plant?.waterAmountMl || 0} ml of water`
    : "no water";

  const localStory = `Today we checked ${plant?.name ?? "this plant"}. The soil was ${String(normalized.soilMoisture).replaceAll("_", " ")}, the leaves looked ${String(normalized.leafCondition).replaceAll("_", " ")}, and the plant received ${wateringText}.`;

  // AI backend call (safe): if backend fails, we keep the app working with mock.
  const ai = await callPlantJournalAI(plant, normalized, previous);
  normalized.aiHealthScore = Number.isFinite(Number(ai.healthScore)) ? Number(ai.healthScore) : 0;
  normalized.aiChangeSinceLastPhoto = ai.changeSinceLastPhoto || "";
  normalized.aiJournalStory = ai.journalStory || localStory;
  normalized.aiCareAdvice = ai.careAdvice || "";
  normalized.aiWarningSigns = Array.isArray(ai.warningSigns) ? ai.warningSigns : [];
  normalized.aiNextAction = ai.nextAction || "";
  normalized.aiSummary = normalized.aiJournalStory || localStory;

  // If AI didn’t fill summary/score, keep friendly defaults
  if (!normalized.aiSummary) normalized.aiSummary = localStory;
  if (!normalized.aiHealthScore) {
    const score = calculatePlantScore(plant, [normalized, ...(previous ? [previous] : [])]);
    normalized.aiHealthScore = score;
  }

  logs.unshift(normalized);
  savePlantLogs(logs);
  return normalized;
}

function migrateRecoveryLogToPlantLogs() {
  // Old recovery-only log → import into the new v2 log store.
  // We keep the old key for now to avoid surprising users.
  const raw = localStorage.getItem(RECOVERY_LOG_KEY);
  if (!raw) return;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }

  const entries = Array.isArray(parsed?.[RECOVERY_PLANT_ID]) ? parsed[RECOVERY_PLANT_ID] : [];
  if (entries.length === 0) return;

  const existing = loadPlantLogs();
  const alreadyImported = existing.some((l) => l.plantId === RECOVERY_PLANT_ID);
  if (alreadyImported) return;

  const imported = entries.map((e) => ({
    id: String(Date.now() + Math.random()),
    plantId: RECOVERY_PLANT_ID,
    date: e.dateISO || todayLocalISODate(),
    photoDataUrl: e.dataUrl || null,
    soilMoisture: "moist",
    lightExposure: "bright_indirect",
    leafCondition: "ok",
    wateringGiven: false,
    waterAmountMl: 0,
    userNotes: "",
    aiSummary: "Imported legacy recovery photo.",
    aiHealthScore: 70,
    aiChangeSinceLastPhoto: "",
    aiJournalStory: "Imported legacy recovery photo.",
  }));

  savePlantLogs([...imported, ...existing]);
}

function loadRecoveryLog() {
  // Shape:
  // { "schefflera_recovery": [{ id, dateISO, dataUrl }] }
  try {
    const raw = localStorage.getItem(RECOVERY_LOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveRecoveryLog(map) {
  localStorage.setItem(RECOVERY_LOG_KEY, JSON.stringify(map));
}

function normalizePlant(p) {
  // Ensures the plant has all fields our UI expects.
  return {
    id: String(p.id ?? Date.now()),
    name: String(p.name ?? "Unnamed plant"),
    species: p.species ? String(p.species) : "",
    nickname: p.nickname ? String(p.nickname) : "",
    status: p.status ? String(p.status) : "healthy",
    wateringIntervalDays: Number.isFinite(Number(p.wateringIntervalDays))
      ? Number(p.wateringIntervalDays)
      : Number.isFinite(Number(p.intervalDays))
        ? Number(p.intervalDays)
        : 7,
    waterAmountMl: Number.isFinite(Number(p.waterAmountMl))
      ? Number(p.waterAmountMl)
      : 200,
    soilCheck: p.soilCheck ? String(p.soilCheck) : "Check the soil before watering.",
    light: p.light ? String(p.light) : "",
    careSummary: p.careSummary ? String(p.careSummary) : "",
    repottingAdvice: p.repottingAdvice ? String(p.repottingAdvice) : "",
    notes: p.notes ? String(p.notes) : "",
    lastWatered: p.lastWatered ? String(p.lastWatered) : null,
    lastChecked: p.lastChecked ? String(p.lastChecked) : null,

    // Plant Library fields (richer, emotional info)
    origin: p.origin ? String(p.origin) : "",
    nativeRegion: p.nativeRegion ? String(p.nativeRegion) : "",
    funFact: p.funFact ? String(p.funFact) : "",
    difficultyLevel: p.difficultyLevel ? String(p.difficultyLevel) : "",
    commonMistakes: Array.isArray(p.commonMistakes) ? p.commonMistakes.map(String) : [],
    signsOfTrouble: Array.isArray(p.signsOfTrouble) ? p.signsOfTrouble.map(String) : [],
    seasonalCare: p.seasonalCare ? String(p.seasonalCare) : "",
    personality: p.personality ? String(p.personality) : "",
    popularity: p.popularity ? String(p.popularity) : "",
    plantStory: p.plantStory ? String(p.plantStory) : "",
  };
}

function ensureInitialPlants() {
  const existing = loadPlants();
  if (existing.length > 0) return;
  savePlants(DEFAULT_PLANTS.map(normalizePlant));
}

function migrateSavedPlantsToLatestModel() {
  const existing = loadPlants();
  if (existing.length === 0) return;

  const normalized = existing.map(normalizePlant);

  // Simple change detection: only write if something actually differs.
  const before = JSON.stringify(existing);
  const after = JSON.stringify(normalized);
  if (before !== after) savePlants(normalized);
}

// ---------- Rendering ----------

function plantNextWatering(plant) {
  if (!plant.lastWatered) return null;
  return addDaysISO(plant.lastWatered, plant.wateringIntervalDays);
}

function plantNeedsWater(plant) {
  const next = plantNextWatering(plant);
  if (!next) return true;
  return daysUntil(next) <= 0;
}

function getTimeOfDayGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

function prettyStatus(status) {
  return String(status ?? "")
    .replaceAll("_", " ")
    .trim();
}

function plantStatusPill(plant) {
  const next = plantNextWatering(plant);
  if (!next) return "Not watered yet";

  const delta = daysUntil(next);
  if (delta < 0) return `Overdue (${Math.abs(delta)}d)`;
  if (delta === 0) return "Water today";
  return `In ${delta}d`;
}

function statusClass(status) {
  const s = String(status || "healthy");
  if (s === "needs_attention") return "status-needs_attention";
  if (s === "recovery") return "status-recovery";
  return "status-healthy";
}

function renderHeroAndMood(plants) {
  const timeEl = document.getElementById("timeOfDay");
  if (timeEl) timeEl.textContent = getTimeOfDayGreeting();

  const total = plants.length || 1;
  const recoveryCount = plants.filter((p) => p.status === "recovery").length;
  const needsWaterCount = plants.filter(plantNeedsWater).length;
  const needsAttentionCount = plants.filter((p) => p.status === "needs_attention").length;
  const healthyCount = Math.max(0, plants.length - needsAttentionCount - recoveryCount);

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
  };

  setText("statHealthy", healthyCount);
  setText("statNeedsAttention", needsAttentionCount + recoveryCount);
  setText("statNeedsWater", needsWaterCount);

  setText("moodHealthyCount", healthyCount);
  setText("moodWaterCount", needsWaterCount);
  setText("moodRecoveryCount", recoveryCount);

  const setBar = (id, fraction) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.width = `${Math.round(clamp01(fraction) * 100)}%`;
  };

  setBar("moodHealthyBar", healthyCount / total);
  setBar("moodWaterBar", needsWaterCount / total);
  setBar("moodRecoveryBar", recoveryCount / total);

  const tipEl = document.getElementById("todayTipText");
  if (tipEl) {
    const day = new Date().getDate(); // 1..31
    const tip = DAILY_TIPS[(day - 1) % DAILY_TIPS.length];
    tipEl.textContent = tip;
  }
}

function renderCare101() {
  const host = document.getElementById("care101List");
  if (!host) return;

  const cards = [
    {
      title: "Soil before schedule",
      text: "Dates are reminders, not orders. Always check the soil before watering. If the soil is still damp, wait.",
      icon: "🪴",
    },
    {
      title: "Drainage matters",
      text: "Most houseplants hate sitting in water. After watering, make sure no water remains trapped in the outer pot.",
      icon: "🫧",
    },
    {
      title: "Light is food",
      text: "Plants get energy from light, not fertilizer. If a plant is weak, first check light and watering before adding fertilizer.",
      icon: "☀️",
    },
    {
      title: "Less panic, more pattern",
      text: "One yellow leaf is not always a crisis. Look for patterns: many yellow leaves, soft stems, pests, or soil that stays wet too long.",
      icon: "📝",
    },
    {
      title: "Winter mode",
      text: "In darker months, many plants grow slower. They usually need less water and less fertilizer.",
      icon: "❄️",
    },
  ];

  host.innerHTML = cards
    .map(
      (c) => `
        <div class="infoCard">
          <div class="infoTop">
            <span class="infoIcon" aria-hidden="true">${c.icon}</span>
            <div class="infoTitle">${c.title}</div>
          </div>
          <div class="infoText">${c.text}</div>
        </div>
      `,
    )
    .join("");
}

function renderChallenges() {
  const host = document.getElementById("challengesList");
  if (!host) return;

  const challenges = [
    {
      title: "7-Day Soil Check",
      goal: "Check the soil daily for 7 days without automatically watering.",
      why: "Learn how quickly each pot dries out.",
    },
    {
      title: "Schefflera Comeback",
      goal: "Take one progress photo every week for 8 weeks.",
      why: "Track recovery slowly and avoid panic-care.",
    },
    {
      title: "Calathea Peace Treaty",
      goal: "Keep humidity stable and avoid direct sun for 14 days.",
      why: "Reduce brown crispy edges.",
    },
    {
      title: "Ficus Stability Challenge",
      goal: "Do not move the Ficus Audrey for 30 days.",
      why: "Ficus plants dislike sudden changes.",
    },
    {
      title: "No Standing Water",
      goal: "After every watering, check the outer pot after 15 minutes and remove excess water.",
      why: "Prevent root rot.",
    },
    {
      title: "New Growth Hunt",
      goal: "Check once a week for new leaves, shoots or healthier color.",
      why: "New growth is often a better success metric than old damaged leaves.",
    },
  ];

  host.innerHTML = challenges
    .map(
      (c) => `
        <div class="challengeCard">
          <div class="challengeTitle">${c.title}</div>
          <div class="challengeMeta"><strong>Goal:</strong> ${c.goal}</div>
          <div class="challengeMeta"><strong>Why it matters:</strong> ${c.why}</div>
          <button class="button buttonGhost startChallenge" type="button">Start challenge</button>
        </div>
      `,
    )
    .join("");
}

function renderRecoveryFeature(plants) {
  const host = document.getElementById("recoveryFeature");
  if (!host) return;

  const recoveryPlant = plants.find((p) => p.id === RECOVERY_PLANT_ID);
  if (!recoveryPlant) {
    host.innerHTML = `<div class="emptyMini">No recovery plant found yet.</div>`;
    return;
  }

  const entries = getLogsForPlant(RECOVERY_PLANT_ID);
  const first = entries[entries.length - 1];
  const dayX = first ? daysSince(first.date) + 1 : 1;
  const progress = clamp01(entries.length / 8); // 8-week cozy challenge
  const heroImage = recoveryHeroImage(entries);
  const overlayLabel = entries.length === 0 ? "Before photo" : "Latest recovery photo";

  host.innerHTML = `
    <div class="recoveryCard recoveryMissionCard" role="button" tabindex="0" aria-label="Open Schefflera Rescue Mission">
      <div class="recoveryMissionDecor" aria-hidden="true">
        <span class="sunBlob"></span>
        <span class="sparkleDot sp1"></span>
        <span class="sparkleDot sp2"></span>
        <span class="sparkleDot sp3"></span>
        <span class="leafParticle lp1"></span>
        <span class="leafParticle lp2"></span>
        <span class="leafParticle lp3"></span>
      </div>

      <div class="recoveryMissionHeader">
        <div class="recoveryMissionTitleRow">
          <div>
            <div class="recoveryMissionTitle">🪴 Schefflera Rescue Mission</div>
            <div class="recoveryMissionSubtitle">A gentle 8-week comeback challenge</div>
          </div>
          <span class="recoveryBadge">Week-by-week recovery</span>
        </div>

        <div class="recoveryMissionMetaRow">
          <div class="recoveryMetaPill">Day <strong>${dayX}</strong></div>
          <div class="recoveryMetaPill">${entries.length} update(s)</div>
          <span class="statusBadge ${statusClass(recoveryPlant.status)}">${prettyStatus(recoveryPlant.status)}</span>
        </div>
      </div>

      <div class="recoveryMissionBody">
        <div class="recoveryHero">
          <img class="recoveryHeroImg" src="${heroImage}" alt="${recoveryPlant.name} recovery photo" />
          <div class="recoveryHeroShade" aria-hidden="true"></div>
          <div class="recoveryHeroLabel">${overlayLabel}</div>
        </div>

        <div class="recoveryMissionCopy">
          <p class="recoveryText">
            Comeback energy. One photo per week, same angle, no panic-care.
          </p>

          <div class="recoveryProgress recoveryProgressWarm">
            <div class="recoveryProgressTop">
              <span>Mission progress</span>
              <span>${Math.round(progress * 100)}%</span>
            </div>
            <div class="recoveryProgressTrack">
              <div class="recoveryProgressFill" style="width:${Math.round(progress * 100)}%"></div>
            </div>
          </div>

          <button class="button buttonPrimary logRecoveryUpdate" type="button">
            📸 Log recovery update
          </button>
          <div class="recoveryFineText">Same angle every week gives the best comparison.</div>
        </div>
      </div>
    </div>
  `;
}

function renderPlantList(plants) {
  const listEl = document.getElementById("plantList");
  const emptyStateEl = document.getElementById("emptyState");
  if (!listEl || !emptyStateEl) return;

  listEl.innerHTML = "";

  if (plants.length === 0) {
    emptyStateEl.hidden = false;
    return;
  }

  emptyStateEl.hidden = true;

  for (const plant of plants) {
    const logs = getLogsForPlant(plant.id);
    const latest = logs[0];
    const game = computeAvatarGameState(plant, logs);
    const score = game.score;
    const mood = moodFromScore(score);

    const nextWater = plantNextWatering(plant);
    const nextWaterText = nextWater ? formatISODate(nextWater) : "—";
    const nextCheck = latest?.date ? addDaysISO(latest.date, 7) : null;
    const nextCheckText = nextCheck ? formatISODate(nextCheck) : "Log first update";

    const li = document.createElement("li");
    li.className = "plantCard plantBuddyCard";
    li.dataset.plantId = plant.id;
    if (!logs.length) li.classList.add("isUnscored");

    const photoUrl = plantImageForId(plant.id);
    const personality = plant.personality || plant.nickname || "A quiet little buddy.";

    li.innerHTML = `
      <div class="buddyBackdrop" style="background-image:url('${photoUrl}')">
        <div class="buddyShade" aria-hidden="true"></div>
      </div>

      <div class="buddyInner">
        <div class="buddyTopRow">
          <div class="buddyTitle">
            <div class="buddyName">${plant.name}</div>
            <div class="buddyPersonality">${personality}</div>
          </div>
        </div>

        <div class="buddyMidRow">
          <div class="buddyAvatarWrap">
            ${renderPlantAvatar(plant, game)}
          </div>

          <div class="buddyEnergy">
            <div class="energyHeader">
              <div class="energyLabel">Plant Energy</div>
              ${
                score === null
                  ? `<div class="energyHint">Not scored yet</div>`
                  : `<div class="energyHint">${mood.label}</div>`
              }
            </div>
            <div class="energyBar">
              <div class="energyFill ${mood.tone}" style="width:${score === null ? 0 : Math.max(0, Math.min(100, score))}%"></div>
            </div>
            <div class="energyMeta">
              ${
                score === null
                  ? `<span class="energyPrompt">Log the first update</span>`
                  : `<span>${mood.label}</span>`
              }
              <span class="energyScore">${score === null ? "—%" : `${score}%`}</span>
            </div>
          </div>
        </div>

        <div class="buddyInfoRow">
          <div class="buddyInfo">
            <div class="buddyInfoLabel">Next watering</div>
            <div class="buddyInfoValue">${nextWaterText}</div>
          </div>
          <div class="buddyInfo">
            <div class="buddyInfoLabel">Next check</div>
            <div class="buddyInfoValue">${nextCheckText}</div>
          </div>
          <div class="buddyInfo">
            <div class="buddyInfoLabel">Light</div>
            <div class="buddyInfoValue">${plant.light || "—"}</div>
          </div>
          <div class="buddyInfo buddyStatusTile ${statusClass(plant.status)}">
            <div class="buddyInfoLabel">Status</div>
            <div class="buddyInfoValue">${prettyStatus(plant.status) || "healthy"}</div>
          </div>
        </div>

        <div class="buddyActions">
          <button class="button buttonPrimary logUpdate" type="button">📝 Log update</button>
          <button class="button buttonGhost waterToday" type="button">💧 Watered</button>
          <button class="button buttonGhost checkedToday" type="button">👀 Checked</button>
        </div>
      </div>
    `;

    listEl.appendChild(li);
  }
}

// ---------- Plant detail view (v2-ready pages) ----------

let activePlantId = null;

function openPlantDetail(plantId) {
  const plant = loadPlants().find((p) => String(p.id) === String(plantId));
  if (!plant) return;

  activePlantId = String(plantId);

  const modal = document.getElementById("plantDetailModal");
  if (!modal) return;

  const titleEl = document.getElementById("detailTitle");
  const speciesEl = document.getElementById("detailSpecies");
  const photoEl = document.getElementById("detailPhoto");
  const scoreEl = document.getElementById("detailScore");
  const moodEl = document.getElementById("detailMood");
  const energyFillEl = document.getElementById("detailEnergyFill");
  const latestDateEl = document.getElementById("detailLatestDate");
  const timelineEl = document.getElementById("journalTimeline");
  const avatarHost = document.getElementById("detailAvatar");
  const waterAmountEl = document.getElementById("detailWaterAmount");
  const soilCheckEl = document.getElementById("detailSoilCheck");
  const lightEl = document.getElementById("detailLight");
  const difficultyEl = document.getElementById("detailDifficulty");
  const careSummaryEl = document.getElementById("detailCareSummary");
  const troubleEl = document.getElementById("detailTrouble");

  const logs = getLogsForPlant(activePlantId);
  const latest = logs[0];
  const game = computeAvatarGameState(plant, logs);
  const score = game.score;
  const mood = moodFromScore(score);

  if (titleEl) titleEl.textContent = plant.name;
  if (speciesEl) speciesEl.textContent = plant.species || "—";
  if (scoreEl) scoreEl.textContent = score === null ? "—%" : `${score}%`;
  if (moodEl) moodEl.textContent = score === null ? "Not scored yet" : mood.label;
  if (energyFillEl) {
    const pct = score === null ? 0 : Math.max(0, Math.min(100, score));
    energyFillEl.style.width = `${pct}%`;
    energyFillEl.classList.remove("good", "warn", "bad", "unknown");
    energyFillEl.classList.add(mood.tone);
  }
  if (latestDateEl) latestDateEl.textContent = latest?.date ? formatISODate(latest.date) : "—";

  if (photoEl) {
    photoEl.src = latest?.photoDataUrl || plantImageForId(plant.id);
    photoEl.alt = `${plant.name} latest photo`;
  }

  if (avatarHost) avatarHost.innerHTML = renderPlantAvatar(plant, game);

  // Plant-specific care info (restores the “specifics” that guide real care decisions)
  if (waterAmountEl) {
    const amt = Number.isFinite(Number(plant.waterAmountMl)) ? Number(plant.waterAmountMl) : 0;
    waterAmountEl.textContent = amt ? `${amt} ml (when it needs water)` : "Use soil check";
  }
  if (soilCheckEl) soilCheckEl.textContent = plant.soilCheck || "Check the top 2–3 cm of soil before watering.";
  if (lightEl) lightEl.textContent = plant.light || "—";
  if (difficultyEl) {
    difficultyEl.textContent = plant.difficultyLevel ? `Difficulty: ${plant.difficultyLevel}` : "—";
  }
  if (careSummaryEl) {
    const parts = [
      plant.careSummary ? String(plant.careSummary) : "",
      plant.repottingAdvice ? `Repotting: ${String(plant.repottingAdvice)}` : "",
      plant.notes ? `Notes: ${String(plant.notes)}` : "",
    ].filter(Boolean);
    careSummaryEl.textContent = parts.length ? parts.join("\n\n") : "—";
  }
  if (troubleEl) {
    const lines = [];
    if (Array.isArray(plant.signsOfTrouble) && plant.signsOfTrouble.length) {
      lines.push(`Watch for: ${plant.signsOfTrouble.map(String).join(" • ")}`);
    }
    if (Array.isArray(plant.commonMistakes) && plant.commonMistakes.length) {
      lines.push(`Common mistakes: ${plant.commonMistakes.map(String).join(" • ")}`);
    }
    if (lines.length) {
      troubleEl.hidden = false;
      troubleEl.textContent = lines.join("\n\n");
    } else {
      troubleEl.hidden = true;
      troubleEl.textContent = "";
    }
  }

  if (timelineEl) {
    if (logs.length === 0) {
      timelineEl.innerHTML = `<div class="emptyMini">No weekly updates yet. Your first one will feel like a tiny victory.</div>`;
    } else {
      timelineEl.innerHTML = logs
        .map(
          (l) => `
          <div class="timelineItem diaryCard">
            <div class="diaryTop">
              <div class="timelineDate">${formatISODate(l.date)}</div>
              <div class="diaryScore">${Number.isFinite(Number(l.aiHealthScore)) ? `${Number(l.aiHealthScore)}%` : "—%"}</div>
            </div>
            <div class="diarySummary">
              <span class="diaryPill">${String(l.soilMoisture || "").replaceAll("_", " ") || "soil"}</span>
              <span class="diaryPill">${String(l.lightExposure || "").replaceAll("_", " ") || "light"}</span>
              <span class="diaryPill">${String(l.leafCondition || "").replaceAll("_", " ") || "leaves"}</span>
              ${
                l.wateringGiven
                  ? `<span class="diaryPill">watered ${Number(l.waterAmountMl || 0)} ml</span>`
                  : `<span class="diaryPill">no water</span>`
              }
            </div>
            <div class="timelineStory">${l.aiJournalStory || l.aiSummary || ""}</div>
            ${
              l.photoDataUrl
                ? `<img class="timelinePhoto" src="${l.photoDataUrl}" alt="Weekly photo ${formatISODate(l.date)}" />`
                : ""
            }
            ${
              l.aiChangeSinceLastPhoto
                ? `<div class="timelineAi"><strong>Change:</strong> ${String(l.aiChangeSinceLastPhoto)}</div>`
                : ""
            }
            ${
              l.aiCareAdvice
                ? `<div class="timelineAi"><strong>Care advice:</strong> ${l.aiCareAdvice}</div>`
                : ""
            }
            ${
              l.aiNextAction
                ? `<div class="timelineAi"><strong>Next action:</strong> ${l.aiNextAction}</div>`
                : ""
            }
            ${
              l.aiWarningSigns && l.aiWarningSigns.length
                ? `<div class="timelineAi"><strong>Watch for:</strong> ${l.aiWarningSigns.map((x) => String(x)).join(", ")}</div>`
                : ""
            }
          </div>
        `,
        )
        .join("");
    }
  }

  // Reset form state
  const form = document.getElementById("weeklyForm");
  if (form) form.hidden = true;

  modal.hidden = false;
  document.body.style.overflow = "hidden";

  // Focus the close button for keyboard users.
  const closeBtn = modal.querySelector?.("[data-close=\"true\"]");
  if (closeBtn && typeof closeBtn.focus === "function") closeBtn.focus();
}

function getActivePlant() {
  if (!activePlantId) return null;
  return loadPlants().find((p) => String(p.id) === String(activePlantId)) || null;
}

function prettyEnum(value) {
  return String(value || "")
    .trim()
    .replaceAll("_", " ");
}

function baselineWaterAmountForPlant(plant) {
  // A gentle baseline (ml) for “a normal watering when soil is dry”.
  // This stays simple and is intentionally not “scientific”.
  const id = String(plant?.id || "");
  const configured = Number.isFinite(Number(plant?.waterAmountMl)) ? Number(plant.waterAmountMl) : 0;
  if (configured > 0) return configured;

  if (id === "ficus_audrey") return 400;
  if (id === "schefflera_healthy") return 250;
  if (id === "schefflera_recovery") return 150;
  if (id === "calathea") return 200;
  if (id === "epipremnum_marble_planet") return 150;
  return 200;
}

function wateringHowToText({ recommendWater, isRecovery }) {
  if (!recommendWater) {
    return "What to do: skip watering today, then re-check the soil in 1–2 days.";
  }

  if (isRecovery) {
    return "How to water: give a gentle drink, then stop. Empty any excess water—recovery plants do better with steady, not extreme, watering.";
  }

  return "How to water: water slowly, pause, water again until the soil is evenly moist. If you see a little drainage, stop and empty the saucer.";
}

function computeWaterGuidance(plant, { soilMoisture, leafCondition, wateringGiven }) {
  const soil = String(soilMoisture || "");
  const leaf = String(leafCondition || "");
  const baseline = baselineWaterAmountForPlant(plant);

  const isCalathea = String(plant?.id) === "calathea";
  const isRecovery = String(plant?.status) === "recovery";
  const isFicus = String(plant?.id) === "ficus_audrey";
  const isEpipremnum = String(plant?.id) === "epipremnum_marble_planet";
  const isSchefflera = String(plant?.id) === "schefflera_healthy" || String(plant?.id) === "schefflera_recovery";

  // Default suggestion
  let title = "Check the soil first";
  let text = "Finger test: check the top 2–3 cm of soil. Soil beats the calendar.";
  let recommendWater = false;
  let recommendedAmount = baseline || 0;
  let severity = "ok"; // ok | warn | bad

  if (soil === "wet") {
    title = "Do not water";
    text =
      "Wet soil is a red flag for overwatering. Let it dry out before watering again. Make sure the pot can drain and no water is sitting underneath.";
    recommendWater = false;
    severity = wateringGiven ? "bad" : "warn";
  } else if (soil === "moist") {
    title = "Usually: wait";
    text = isCalathea
      ? "Calathea likes slightly moist soil, but not soggy. If the top layer is moist, skip watering today."
      : "Moist soil usually means no water today. Re-check in 1–2 days.";
    recommendWater = false;
    severity = wateringGiven ? "warn" : "ok";
  } else if (soil === "slightly_moist") {
    title = "Probably wait (unless very droopy)";
    text = isCalathea
      ? "Slightly moist is a good place for Calathea. Water only if the top feels dry or leaves are curling from thirst."
      : "Slightly moist usually means you can wait. If leaves are drooping and it’s been many days since watering, consider a small drink.";
    recommendWater = false;
    severity = wateringGiven ? "warn" : "ok";
    if (leaf === "drooping" && !wateringGiven) {
      text += " If drooping + soil is only slightly moist, check for root stress too (not only thirst).";
    }
  } else if (soil === "dry") {
    title = "Yes: water is likely needed";
    text = isRecovery
      ? "Dry soil + recovery plant: water gently, don’t flood. Stability beats extremes."
      : "Dry soil is your best “go” signal. Water slowly until the soil is evenly moist, then empty any excess water.";
    recommendWater = true;
    recommendedAmount = baseline;
    severity = "ok";
  }

  // Plant-specific nuance (simple + practical)
  if (recommendWater) {
    if (isCalathea && soil === "dry") {
      text += " Calathea prefers smaller, more consistent waterings—aim for evenly moist, not soaked.";
    }
    if (isFicus && soil === "dry") {
      text += " Ficus prefers a proper drink when dry, then a longer wait—don’t keep it constantly moist.";
    }
    if (isEpipremnum && soil === "dry") {
      text += " Epipremnum is happier slightly on the dry side than sitting wet.";
    }
    if (isSchefflera && soil === "dry") {
      text += " Schefflera likes to dry a bit between waterings—avoid watering again while it’s still moist.";
    }
  }

  // Leaf signals: add nuance (leaf symptoms can be over- or under-watering)
  if (leaf === "yellowing" && (soil === "moist" || soil === "wet")) {
    text += " Yellowing + wet/moist often points to too much water—hold off and let it dry.";
    severity = "warn";
  }
  if (leaf === "brown_edges" && isCalathea) {
    text += " Brown edges on Calathea are often humidity/water-quality issues, not just watering amount.";
  }
  if (leaf === "pests_suspected") {
    text += " If pests are suspected, watering won’t fix it—inspect leaves (especially undersides) and isolate if needed.";
  }

  // Add a concrete “what to do next” step every time (reduces indecision)
  text += ` ${wateringHowToText({ recommendWater, isRecovery })}`;

  // If they watered even though we suggest “no water”, give a soft recovery step.
  if (!recommendWater && wateringGiven && (soil === "wet" || soil === "moist" || soil === "slightly_moist")) {
    text += " If you already watered: don’t panic—just ensure drainage, empty the saucer, and wait longer before the next watering.";
  }

  return {
    title,
    text,
    recommendWater,
    recommendedAmountMl: Number.isFinite(Number(recommendedAmount)) ? Number(recommendedAmount) : 0,
    severity,
  };
}

function updateWeeklyWaterGuide() {
  const plant = getActivePlant();
  const host = document.getElementById("weeklyWaterGuide");
  if (!host) return;

  const soilMoisture = document.getElementById("weeklySoilMoisture")?.value;
  const leafCondition = document.getElementById("weeklyLeafCondition")?.value;
  const wateringGiven = document.getElementById("weeklyWateringGiven")?.value === "yes";
  const amountInput = document.getElementById("weeklyWaterAmount");
  const amountMl = Number(amountInput?.value || 0);

  const textEl = document.getElementById("weeklyWaterGuideText");
  const metaEl = document.getElementById("weeklyWaterGuideMeta");

  if (!plant || !textEl || !metaEl) return;

  const guide = computeWaterGuidance(plant, { soilMoisture, leafCondition, wateringGiven });

  textEl.textContent = `${guide.title}. ${guide.text}`;

  const pills = [];
  if (guide.recommendWater && guide.recommendedAmountMl) {
    pills.push(`<span class="guidePill">Suggested: ${guide.recommendedAmountMl} ml</span>`);
  } else {
    pills.push(`<span class="guidePill">Suggested: no water</span>`);
  }
  pills.push(`<span class="guidePill">Soil: ${prettyEnum(soilMoisture) || "—"}</span>`);
  pills.push(`<span class="guidePill">Leaves: ${prettyEnum(leafCondition) || "—"}</span>`);

  // Safety warning if user says they watered despite wet/moist soil
  const warn =
    wateringGiven && (String(soilMoisture) === "wet" || String(soilMoisture) === "moist");
  if (warn) pills.push(`<span class="guidePill isBad">Careful: soil isn’t dry</span>`);
  if (!warn && guide.severity === "warn") pills.push(`<span class="guidePill isWarn">Extra check</span>`);

  metaEl.innerHTML = pills.join("");

  // Convenience: if they picked "yes" but left amount empty, prefill with baseline suggestion.
  if (wateringGiven && (!Number.isFinite(amountMl) || amountMl <= 0) && guide.recommendedAmountMl) {
    amountInput.value = String(guide.recommendedAmountMl);
  }
}

function closePlantDetail() {
  const modal = document.getElementById("plantDetailModal");
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = "";
  activePlantId = null;
}

function openWeeklyForm() {
  const form = document.getElementById("weeklyForm");
  if (!form) return;
  form.hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
  updateWeeklyWaterGuide();
}

function closeWeeklyForm() {
  const form = document.getElementById("weeklyForm");
  if (!form) return;
  form.hidden = true;
}

function render() {
  const plants = loadPlants();
  renderHeroAndMood(plants);
  renderCare101();
  renderChallenges();
  renderRecoveryFeature(plants);
  renderPlantList(plants);
}

// ---------- Actions ----------

function addPlant({ name, wateringIntervalDays }) {
  const plants = loadPlants();

  plants.unshift({
    id: String(Date.now()),
    name,
    species: "",
    nickname: "",
    status: "healthy",
    wateringIntervalDays,
    waterAmountMl: 200,
    soilCheck: "Check the top 2–3 cm of soil. Water only if it feels dry.",
    light: "",
    careSummary: "",
    repottingAdvice: "",
    notes: "",
    lastWatered: null,
    lastChecked: null,

    // Plant Library fields
    origin: "",
    nativeRegion: "",
    funFact: "",
    difficultyLevel: "",
    commonMistakes: [],
    signsOfTrouble: [],
    seasonalCare: "",
    personality: "",
    popularity: "",
    plantStory: "",
  });

  savePlants(plants);
  render();
}

function markWateredToday(plantId) {
  const plants = loadPlants();
  const idx = plants.findIndex((p) => p.id === plantId);
  if (idx === -1) return;

  plants[idx] = {
    ...plants[idx],
    lastWatered: todayLocalISODate(),
    lastChecked: todayLocalISODate(),
  };

  savePlants(plants);
  render();
}

function markCheckedToday(plantId) {
  const plants = loadPlants();
  const idx = plants.findIndex((p) => p.id === plantId);
  if (idx === -1) return;

  plants[idx] = {
    ...plants[idx],
    lastChecked: todayLocalISODate(),
  };

  savePlants(plants);
  render();
}

function seedDemoPlants() {
  // Beginner-friendly: load the provided sample dataset.
  savePlants(DEFAULT_PLANTS.map(normalizePlant));
  render();
}

function addRecoveryPhoto({ plantId, dateISO, dataUrl }) {
  const map = loadRecoveryLog();
  const existing = Array.isArray(map[plantId]) ? map[plantId] : [];
  map[plantId] = [{ id: String(Date.now()), dateISO, dataUrl }, ...existing];
  saveRecoveryLog(map);
  render();
}

// ---------- App bootstrap ----------

function init() {
  const form = document.getElementById("plantForm");
  const nameInput = document.getElementById("plantName");
  const intervalInput = document.getElementById("plantInterval");
  const seedBtn = document.getElementById("seedDemo");
  const exportBtn = document.getElementById("exportBackup");
  const importBtn = document.getElementById("importBackup");
  const importFile = document.getElementById("importBackupFile");

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = nameInput.value.trim();
    const wateringIntervalDays = Number(intervalInput.value);

    if (!name) return;
    if (!Number.isFinite(wateringIntervalDays) || wateringIntervalDays < 1) return;

    addPlant({ name, wateringIntervalDays });

    nameInput.value = "";
    nameInput.focus();
  });

  // Event delegation: one click handler for the whole list.
  document.getElementById("plantList").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    const card = e.target.closest(".plantCard");

    // Button actions (keep existing functionality)
    if (btn && card) {
      if (btn.classList.contains("logUpdate")) {
        openPlantDetail(card.dataset.plantId);
        openWeeklyForm();
        return;
      }
      if (btn.classList.contains("waterToday")) {
        markWateredToday(card.dataset.plantId);
        return;
      }
      if (btn.classList.contains("checkedToday")) {
        markCheckedToday(card.dataset.plantId);
        return;
      }
    }

    // Ignore clicks inside interactive elements (details/summary/inputs)
    if (e.target.closest("summary, details, input, textarea, select, a, button")) return;

    // Open plant detail view
    if (card) openPlantDetail(card.dataset.plantId);
  });

  // Recovery: keep button working by opening the detail view on the recovery plant.
  const recoveryHost = document.getElementById("recoveryFeature");
  if (recoveryHost) {
    recoveryHost.addEventListener("click", (e) => {
      // Clicking the recovery card OR its CTA opens the recovery log flow.
      const card = e.target.closest(".recoveryMissionCard");
      const btn = e.target.closest("button");
      if (!card && !btn) return;

      if (btn && !btn.classList.contains("logRecoveryUpdate")) return;
      openPlantDetail(RECOVERY_PLANT_ID);
      openWeeklyForm();
    });

    // Keyboard accessibility: Enter/Space on the card triggers the same flow.
    recoveryHost.addEventListener("keydown", (e) => {
      const card = e.target.closest?.(".recoveryMissionCard");
      if (!card) return;
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      openPlantDetail(RECOVERY_PLANT_ID);
      openWeeklyForm();
    });
  }

  // Plant detail modal events
  const modal = document.getElementById("plantDetailModal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.dataset.close === "true") closePlantDetail();
    });
  }

  const openWeeklyBtn = document.getElementById("openWeeklyForm");
  if (openWeeklyBtn) openWeeklyBtn.addEventListener("click", openWeeklyForm);

  const cancelWeeklyBtn = document.getElementById("cancelWeeklyForm");
  if (cancelWeeklyBtn) cancelWeeklyBtn.addEventListener("click", closeWeeklyForm);

  // Check-in flow: open picker → choose plant → open weekly update
  const startCheckinBtn = document.getElementById("startCheckin");
  if (startCheckinBtn) startCheckinBtn.addEventListener("click", openCheckinPicker);

  const checkinModal = document.getElementById("checkinModal");
  if (checkinModal) {
    checkinModal.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.dataset.close === "true") closeCheckinPicker();
    });
  }

  const weeklyForm = document.getElementById("weeklyForm");
  if (weeklyForm) {
    // Live watering guidance while you fill in the weekly check-in.
    const watchIds = [
      "weeklySoilMoisture",
      "weeklyLeafCondition",
      "weeklyWateringGiven",
      "weeklyWaterAmount",
    ];
    for (const id of watchIds) {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", updateWeeklyWaterGuide);
      // Number input feels nicer if we also respond to typing.
      if (el && id === "weeklyWaterAmount") el.addEventListener("input", updateWeeklyWaterGuide);
    }

    weeklyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activePlantId) return;

      const photoInput = document.getElementById("weeklyPhoto");
      const soilMoisture = document.getElementById("weeklySoilMoisture")?.value;
      const lightExposure = document.getElementById("weeklyLightExposure")?.value;
      const leafCondition = document.getElementById("weeklyLeafCondition")?.value;
      const wateringGiven = document.getElementById("weeklyWateringGiven")?.value === "yes";
      const waterAmountMl = Number(document.getElementById("weeklyWaterAmount")?.value || 0);
      const userNotes = String(document.getElementById("weeklyNotes")?.value || "");

      let photoDataUrl = null;
      const file = photoInput?.files && photoInput.files[0];
      if (file) {
        photoDataUrl = await compressImageFileToDataUrl(file, { maxSize: 1280, quality: 0.82 });
      }

      await addPlantLogEntry({
        plantId: activePlantId,
        date: todayLocalISODate(),
        photoDataUrl,
        soilMoisture,
        lightExposure,
        leafCondition,
        wateringGiven,
        waterAmountMl,
        userNotes,
      });

      // Clear form for next time
      weeklyForm.reset();
      closeWeeklyForm();
      const loggedPlantId = activePlantId;
      closePlantDetail();
      render();
      celebrateLogSaved(loggedPlantId);
    });
  }

  seedBtn.addEventListener("click", seedDemoPlants);

  // Backup / restore
  if (exportBtn) exportBtn.addEventListener("click", exportBackup);
  if (importBtn && importFile) {
    importBtn.addEventListener("click", () => importFile.click());
    importFile.addEventListener("change", async () => {
      const file = importFile.files && importFile.files[0];
      if (!file) return;
      await importBackupFile(file);
      importFile.value = "";
    });
  }

  const challengesHost = document.getElementById("challengesList");
  if (challengesHost) {
    challengesHost.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      if (!btn.classList.contains("startChallenge")) return;
      alert("Challenge started!");
    });
  }

  ensureInitialPlants();
  migrateSavedPlantsToLatestModel();
  migrateRecoveryLogToPlantLogs();
  render();
  registerServiceWorker();
}

function exportBackup() {
  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    plants: loadPlants(),
    plantLogsV2: loadPlantLogs(),
  };

  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `marty-plant-care-backup-${todayLocalISODate()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  showToast("Backup exported ✅");
}

async function importBackupFile(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);

    const plants = Array.isArray(data?.plants) ? data.plants.map(normalizePlant) : null;
    const logs = Array.isArray(data?.plantLogsV2) ? data.plantLogsV2 : null;

    if (!plants || !logs) {
      showToast("That file does not look like a valid backup.");
      return;
    }

    const okPlants = savePlants(plants);
    const okLogs = savePlantLogs(logs);
    if (!okPlants || !okLogs) return;

    render();
    showToast("Backup imported 🌿");
  } catch {
    showToast("Import failed. Please try a different file.");
  }
}

function openCheckinPicker() {
  const modal = document.getElementById("checkinModal");
  const host = document.getElementById("checkinPlantList");
  if (!modal || !host) return;

  const plants = loadPlants();
  host.innerHTML = plants
    .map((p) => {
      const photo = plantImageForId(p.id);
      const logs = getLogsForPlant(p.id);
      const score = logs.length ? calculatePlantScore(p, logs) : null;
      const mood = moodFromScore(score);
      return `
        <button class="pickerItem" type="button" data-plant-id="${p.id}">
          <span class="pickerThumb" style="background-image:url('${photo}')"></span>
          <span class="pickerMain">
            <span class="pickerName">${p.name}</span>
            <span class="pickerMeta">${mood.label}${score === null ? "" : ` • ${score}%`}</span>
          </span>
          <span class="pickerGo" aria-hidden="true">›</span>
        </button>
      `;
    })
    .join("");

  host.onclick = (e) => {
    const btn = e.target.closest(".pickerItem");
    if (!btn) return;
    const plantId = btn.getAttribute("data-plant-id");
    if (!plantId) return;
    closeCheckinPicker();
    openPlantDetail(plantId);
    openWeeklyForm();
  };

  modal.hidden = false;
  document.body.style.overflow = "hidden";

  // Focus first item for keyboard users (if present).
  window.setTimeout(() => {
    const first = host.querySelector?.(".pickerItem");
    if (first && typeof first.focus === "function") first.focus();
  }, 0);
}

function closeCheckinPicker() {
  const modal = document.getElementById("checkinModal");
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = "";
}

function celebrateLogSaved(plantId) {
  const id = String(plantId || "");
  showToast("Weekly update saved 🌿");

  // Add a quick "pop" animation to the buddy card (home screen).
  const card = document.querySelector(`.plantCard[data-plant-id="${CSS.escape(id)}"]`);
  if (card) {
    card.classList.remove("justLogged");
    // Reflow to restart animation
    // eslint-disable-next-line no-unused-expressions
    card.offsetWidth;
    card.classList.add("justLogged");
    window.setTimeout(() => card.classList.remove("justLogged"), 1400);
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function showToast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = String(message || "");
  document.body.appendChild(el);
  window.setTimeout(() => el.classList.add("toastIn"), 10);
  window.setTimeout(() => el.classList.remove("toastIn"), 2200);
  window.setTimeout(() => el.remove(), 2600);
}

async function compressImageFileToDataUrl(file, { maxSize = 1280, quality = 0.82 } = {}) {
  // Resizes + compresses a photo before saving it to localStorage.
  // This keeps the journal fast and prevents storage from filling up too quickly.
  if (!file) return null;

  const dataUrl = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
  if (!dataUrl) return null;

  // If it's already small-ish (or not an image), keep as-is.
  if (!String(dataUrl).startsWith("data:image/")) return dataUrl;

  const img = await new Promise((resolve) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = dataUrl;
  });
  if (!img) return dataUrl;

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return dataUrl;

  const scale = Math.min(1, maxSize / Math.max(w, h));
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = tw;
  canvas.height = th;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return dataUrl;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(img, 0, 0, tw, th);

  // JPEG is much smaller than PNG for photos.
  return canvas.toDataURL("image/jpeg", quality);
}

function registerServiceWorker() {
  // Register the service worker so the app works offline.
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", async () => {
    try {
      // Relative URL makes this more portable (subfolders, etc.).
      const reg = await navigator.serviceWorker.register("service-worker.js");

      const banner = document.getElementById("updateBanner");
      const refreshBtn = document.getElementById("refreshUpdate");

      const showUpdate = () => {
        if (!banner || !refreshBtn) return;
        banner.hidden = false;
        refreshBtn.onclick = () => {
          // Ask the waiting SW (if any) to activate.
          if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
          // Fallback: just reload; on next load the new SW should control.
          window.location.reload();
        };
      };

      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener("statechange", () => {
          // "installed" + controller means we already had an SW, so this is an update.
          if (sw.state === "installed" && navigator.serviceWorker.controller) showUpdate();
        });
      });

      navigator.serviceWorker.addEventListener("controllerchange", () => {
        // New SW took control. Reload to ensure new JS/CSS is used.
        window.location.reload();
      });
    } catch {
      // If SW registration fails (e.g., not on HTTPS), the app still works online.
    }
  });
}

init();

