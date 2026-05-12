/**
 * Local AI backend (Express)
 *
 * Why a backend?
 * - Your OpenAI API key must never be exposed in the browser.
 * - The backend reads OPENAI_API_KEY from .env and talks to OpenAI.
 *
 * Run:
 *   cd backend
 *   npm install
 *   cp .env.example .env   # add your OPENAI_API_KEY
 *   npm run dev
 *
 * Frontend will call:
 *   POST http://localhost:3001/api/plant-journal
 */

const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

let OpenAI = null;
if (OPENAI_API_KEY) {
  // Only require the OpenAI SDK when we actually have a key.
  // This keeps the server usable without any setup (mock mode).
  OpenAI = require("openai");
}

const app = express();

// Allow requests from local dev servers (frontend).
app.use(
  cors({
    origin: true, // reflect request origin (OK for local dev)
    credentials: false,
  }),
);

app.use(express.json({ limit: "8mb" })); // photos can be big; keep it reasonable

app.get("/health", (req, res) => {
  res.json({ ok: true, mode: OPENAI_API_KEY ? "openai" : "mock" });
});

function mockPlantJournal(plant, entry, previousEntry) {
  const name = plant?.name ?? "your plant";
  const soil = entry?.soilMoisture ?? "unknown";
  const leaf = entry?.leafCondition ?? "unknown";
  const water = entry?.wateringGiven
    ? `${entry?.waterAmountMl ?? 0} ml`
    : "no water";

  return {
    healthScore: 72,
    changeSinceLastPhoto: previousEntry ? "Small week-to-week changes." : "Baseline entry created.",
    journalStory: `Marty’s Journal: Today we checked ${name}. The soil was ${soil.replaceAll("_", " ")}, the leaves looked ${leaf.replaceAll("_", " ")}, and we gave ${water}.`,
    careAdvice: "Keep it simple: check the soil before watering, and aim for stable light.",
    warningSigns: [],
    nextAction: "Check again in a few days and look for new growth.",
  };
}

app.post("/api/plant-journal", async (req, res) => {
  const { plant, entry, previousEntry } = req.body ?? {};

  // Always support mock mode for easy testing.
  if (!OPENAI_API_KEY) {
    return res.json({ ok: true, mode: "mock", ...mockPlantJournal(plant, entry, previousEntry) });
  }

  try {
    const client = new OpenAI({ apiKey: OPENAI_API_KEY });

    const instruction = `
You are a warm, beginner-friendly plant companion.
Return ONLY valid JSON with this exact shape:
{
  "healthScore": 0-100,
  "changeSinceLastPhoto": "string",
  "journalStory": "string",
  "careAdvice": "string",
  "warningSigns": ["string", ...],
  "nextAction": "string"
}

Tone rules:
- warm, playful, encouraging
- not fear-based
- do not sound medical
- keep advice short and practical
`;

    const userPayload = {
      plant,
      entry,
      previousEntry,
      notes: "The user is Marty. Keep it personal and cozy.",
    };

    // OpenAI Responses API (text output). We ask for pure JSON and then parse it.
    const response = await client.responses.create({
      model: "gpt-4o-mini",
      input: [
        { role: "system", content: instruction },
        { role: "user", content: JSON.stringify(userPayload) },
      ],
    });

    const text =
      // The SDK provides output_text on Responses.
      response.output_text ||
      // Fallback: try to reconstruct from output array if needed.
      (Array.isArray(response.output)
        ? response.output
            .flatMap((o) => o.content || [])
            .map((c) => c.text)
            .filter(Boolean)
            .join("\n")
        : "");

    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      // If the model returned extra text, try to extract the first JSON object.
      const start = text.indexOf("{");
      const end = text.lastIndexOf("}");
      if (start !== -1 && end !== -1 && end > start) {
        parsed = JSON.parse(text.slice(start, end + 1));
      }
    }

    if (!parsed || typeof parsed !== "object") {
      return res.json({
        ok: true,
        mode: "openai_unparseable",
        ...mockPlantJournal(plant, entry, previousEntry),
      });
    }

    return res.json({ ok: true, mode: "openai", ...parsed });
  } catch (err) {
    // Safety net: keep the app working even if OpenAI fails.
    return res.status(200).json({
      ok: true,
      mode: "openai_error_fallback",
      error: String(err?.message || err),
      ...mockPlantJournal(plant, entry, previousEntry),
    });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`[backend] listening on http://localhost:${PORT}`);
  console.log(`[backend] mode: ${OPENAI_API_KEY ? "openai" : "mock"} (set OPENAI_API_KEY to enable)`);
});

