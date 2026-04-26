import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const fallbackArticles = [
  {
    title: "Tariff uncertainty pressures electronics sourcing",
    domain: "scenario-signal.local",
    seendate: "fallback",
    sourcecountry: "global"
  },
  {
    title: "Supplier lead times rise for motor-control components",
    domain: "scenario-signal.local",
    seendate: "fallback",
    sourcecountry: "global"
  },
  {
    title: "Port-delay watch increases procurement schedule risk",
    domain: "scenario-signal.local",
    seendate: "fallback",
    sourcecountry: "global"
  }
];

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function fallbackBrief(payload, reason = "OpenAI unavailable") {
  const affected = payload.analysis?.affected;
  const split = payload.analysis?.scenarios?.split;
  const ignore = payload.analysis?.scenarios?.ignore;

  return [
    `AI fallback brief (${reason}).`,
    "",
    `The build-critical risk is ${affected?.partId || "the selected part"}: ${affected?.name || "component"}.`,
    `Inventory coverage is ${affected?.inventory ?? 0}/${affected?.required ?? 0}, with a ${affected?.gap ?? 0}-unit shortage and ${affected?.leadTime ?? 0}-day lead time.`,
    `The deterministic risk engine scores this at ${payload.analysis?.score ?? 0}/100 because inventory, lead time, origin exposure, and dependency criticality combine into a deadline risk.`,
    "",
    `Recommended action: split the order. This keeps readiness near ${split?.readiness ?? "n/a"}% versus ${ignore?.readiness ?? "n/a"}% if ignored, while avoiding full-expedite budget pressure.`,
    "Human checkpoint: approve alternate sourcing only after incoming inspection passes."
  ].join("\n");
}

function hackathonApiPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), "");
  const openAiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;

  return {
    name: "hackathon-api",
    configureServer(server) {
      server.middlewares.use("/api/live-signals", async (_request, response) => {
        response.setHeader("Content-Type", "application/json");

        try {
          const query = encodeURIComponent("tariff supply chain electronics supplier delay port congestion");
          const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${query}&mode=ArtList&format=json&maxrecords=3&sort=HybridRel`;
          const upstream = await fetch(url);
          if (!upstream.ok) throw new Error(`GDELT returned ${upstream.status}`);

          const data = await upstream.json();
          const articles = Array.isArray(data.articles) ? data.articles.slice(0, 3) : [];
          if (!articles.length) throw new Error("No live articles returned.");

          response.end(JSON.stringify({ source: "live", articles }));
        } catch (error) {
          response.end(JSON.stringify({
            source: "fallback",
            message: error.message || "Live source unavailable",
            articles: fallbackArticles
          }));
        }
      });

      server.middlewares.use("/api/analyst-brief", async (request, response) => {
        response.setHeader("Content-Type", "application/json");

        if (request.method !== "POST") {
          response.statusCode = 405;
          response.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        let payload;
        try {
          payload = await readJsonBody(request);
        } catch {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: "Invalid JSON body" }));
          return;
        }

        if (!openAiKey) {
          response.end(JSON.stringify({
            source: "deterministic-fallback",
            brief: fallbackBrief(payload, "OPENAI_API_KEY missing")
          }));
          return;
        }

        try {
          const upstream = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openAiKey}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              model: "gpt-4.1-mini",
              input: [
                {
                  role: "system",
                  content: "You are a concise procurement risk analyst. Use only the supplied BOM, signal, risk, and scenario data. Do not invent suppliers, prices, or sources."
                },
                {
                  role: "user",
                  content: `Create a judge-readable procurement analyst brief in 6 short bullets. Include: risk driver, impacted part, evidence, recommended action, tradeoff, human approval checkpoint.\n\n${JSON.stringify(payload, null, 2)}`
                }
              ],
              temperature: 0.2,
              max_output_tokens: 450
            })
          });

          if (!upstream.ok) throw new Error(`OpenAI returned ${upstream.status}`);
          const data = await upstream.json();
          const text = data.output_text || data.output?.flatMap((item) => item.content || []).map((item) => item.text || "").join("\n").trim();
          if (!text) throw new Error("OpenAI returned an empty brief");

          response.end(JSON.stringify({ source: "openai", brief: text }));
        } catch (error) {
          response.end(JSON.stringify({
            source: "deterministic-fallback",
            brief: fallbackBrief(payload, error.message || "OpenAI request failed")
          }));
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), hackathonApiPlugin(mode)]
}));
