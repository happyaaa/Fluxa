import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  DatabaseZap,
  Factory,
  FileText,
  Lightbulb,
  Mail,
  Play,
  RotateCcw,
  ShieldCheck,
  TableProperties,
  Wand2,
  Zap
} from "lucide-react";
import React, { useMemo, useState } from "react";

const sampleCsv = `part_id,name,supplier,country,inventory,required,lead_time,unit_cost,dependency
FRAME-8,Frame Kit,Midwest Carbon,USA,120,80,7,42,Airframe
IMU-9,IMU Sensor,InertialWorks,Taiwan,92,80,12,85,Navigation
MC-42,Motor Controller,Shenzhen AeroParts,China,36,80,24,120,Flight control
BAT-6S,Battery Cell,VoltEdge Korea,Korea,160,120,10,38,Power
PROP-12,Propeller Set,AeroMold USA,USA,88,80,6,12,Propulsion`;

const idleSignals = [
  ["Supplier email monitored", "Normal", "No critical delivery promise has changed."],
  ["Tariff watchlist", "Electronics", "Motor-control categories are under watch, but no action is required."],
  ["Port status", "Stable", "LA/LB delay signal is within the normal range."]
];

const shockSignals = [
  ["Supplier lead time jumped", "87% confidence", "Primary electronics supplier moved lead time beyond the build window."],
  ["Tariff exposure rising", "Origin docs", "China-origin motor-control parts are flagged for duty and certificate-of-origin risk."],
  ["LA/LB congestion", "+4.2 days", "Port-delay signal increases schedule risk for ocean freight."]
];

const sourceNotes = {
  live: "Third-party news signal",
  fallback: "Demo-stable fallback signal",
  idle: "Local monitor state"
};

function classNames(...items) {
  return items.filter(Boolean).join(" ");
}

function parseCsv(text) {
  const normalized = text.replace(/\\n/g, "\n");
  const lines = normalized.trim().split(/\r?\n/).filter(Boolean);
  const headers = lines[0].split(",").map((header) => header.trim());

  return lines.slice(1).map((line) => {
    const values = line.split(",").map((value) => value.trim());
    const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
    return {
      partId: row.part_id || row.partId || "PART",
      name: row.name || "Unnamed part",
      supplier: row.supplier || "Unknown supplier",
      country: row.country || "Unknown",
      inventory: Number(row.inventory || 0),
      required: Number(row.required || 0),
      leadTime: Number(row.lead_time || row.leadTime || 0),
      unitCost: Number(row.unit_cost || row.unitCost || 0),
      dependency: row.dependency || "Build"
    };
  });
}

function scorePart(part, shockActive) {
  const gap = Math.max(0, part.required - part.inventory);
  const gapPressure = part.required ? Math.min(1, gap / part.required) * 40 : 0;
  const leadPressure = Math.min(1, part.leadTime / 21) * 25;
  const countryPressure = shockActive && part.country.toLowerCase().includes("china") ? 20 : 0;
  const dependencyPressure = /flight|control|power|critical/i.test(part.dependency) ? 15 : 5;
  return Math.round(Math.min(100, gapPressure + leadPressure + countryPressure + dependencyPressure));
}

function analyzeBom(rows, shockActive) {
  const scored = rows.map((part) => ({
    ...part,
    gap: Math.max(0, part.required - part.inventory),
    riskScore: scorePart(part, shockActive)
  }));

  const affected = [...scored].sort((a, b) => b.riskScore - a.riskScore)[0] ?? scored[0];
  const score = affected?.riskScore ?? 0;
  const emergencyBase = (affected?.gap ?? 0) * (affected?.unitCost || 1);
  const ignoreCost = Math.round((emergencyBase * 1.36) / 100) * 100;
  const expediteCost = Math.round((emergencyBase * 1.82) / 100) * 100;
  const splitCost = Math.round((emergencyBase * 0.91) / 100) * 100;

  const scenarios = {
    ignore: {
      label: "Ignore",
      readiness: shockActive ? Math.max(35, Math.round(96 - score * 0.65)) : 71,
      delay: shockActive ? Math.max(3, Math.round(score / 7.3)) : 0,
      cost: shockActive ? ignoreCost : 0,
      risk: shockActive ? "Critical" : "standby",
      summary: shockActive
        ? `Build slips because ${affected.name} cannot cover the required quantity.`
        : "Inject the supply shock to activate the simulator."
    },
    expedite: {
      label: "Expedite all",
      readiness: shockActive ? 91 : 71,
      delay: 0,
      cost: shockActive ? expediteCost : 0,
      risk: shockActive ? "Budget overrun" : "standby",
      summary: shockActive
        ? "Schedule is protected, but the procurement reserve is heavily consumed."
        : "Inject the supply shock to activate the simulator."
    },
    split: {
      label: "Split order",
      readiness: shockActive ? Math.max(74, 90 - Math.round(score / 14)) : 71,
      delay: shockActive ? 2 : 0,
      cost: shockActive ? splitCost : 0,
      risk: shockActive ? "Managed" : "standby",
      summary: shockActive
        ? "Demo-critical quantity is protected while budget impact stays lower than full expedite."
        : "Inject the supply shock to activate the simulator."
    }
  };

  return {
    scored,
    affected,
    score,
    scenarios,
    decisions: affected
      ? [
          [`Split ${affected.partId} sourcing`, `Keep part of the order with ${affected.supplier} and move the balance to an alternate supplier to reduce country and lead-time concentration.`],
          ["Air freight emergency quantity", `Expedite ${Math.min(20, affected.gap || 20)} units for integration testing while the bulk order follows.`],
          ["Add inspection checkpoint", `Quality-check alternate ${affected.name} units before ${affected.dependency.toLowerCase()} integration.`]
        ]
      : [["No active intervention", "The system is monitoring supplier, tariff, freight, and inventory signals."]]
  };
}

function Metric({ label, value, tone = "neutral" }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong className={tone}>{value}</strong>
    </div>
  );
}

function SignalCard({ signal, active }) {
  const sourceType = signal[3] || (active ? "fallback" : "idle");

  return (
    <article className={classNames("signal-card", active && "active")}>
      <div>
        <strong>{signal[0]}</strong>
        <p>{signal[2]}</p>
      </div>
      <span>{signal[1]}</span>
      <small>{sourceNotes[sourceType] || sourceNotes.fallback}</small>
    </article>
  );
}

function ProgressBar({ value, tone }) {
  return (
    <div className="progress">
      <div style={{ width: `${value}%` }} className={tone} />
    </div>
  );
}

function SupplyRouteMap({ active, affected }) {
  const origin = affected?.country === "China" ? "Shenzhen" : affected?.country || "Supplier";
  return (
    <div className={classNames("route-map", active && "active")}>
      <div className="map-grid" />
      <svg viewBox="0 0 680 260" role="img" aria-label="Supply route from supplier origin to Chicago">
        <path className="route-shadow" d="M96 164 C214 78, 318 90, 414 132 S548 190, 596 112" />
        <path className="route-line" d="M96 164 C214 78, 318 90, 414 132 S548 190, 596 112" />
        <g className="node-map origin">
          <circle cx="96" cy="164" r="9" />
          <text x="74" y="196">{origin}</text>
        </g>
        <g className="node-map port">
          <circle cx="414" cy="132" r="9" />
          <text x="383" y="104">LA/LB Port</text>
        </g>
        <g className="node-map destination">
          <circle cx="596" cy="112" r="9" />
          <text x="564" y="88">Chicago</text>
        </g>
        {active && (
          <>
            <circle className="pulse p1" cx="96" cy="164" r="22" />
            <circle className="pulse p2" cx="414" cy="132" r="26" />
            <path className="risk-sweep" d="M96 164 C214 78, 318 90, 414 132 S548 190, 596 112" />
          </>
        )}
      </svg>
      <div className="map-legend">
        <span><i className="dot cyan" /> Supplier origin</span>
        <span><i className="dot amber" /> Port delay</span>
        <span><i className="dot red" /> Tariff exposure</span>
      </div>
    </div>
  );
}

function AgentTimeline({ active, step, affected, scenarios }) {
  const events = [
    ["00:00", "Signal", "Supply shock detected"],
    ["00:04", "Map", `${affected?.partId ?? "Part"} linked to ${affected?.dependency ?? "build"}`],
    ["00:08", "Cost", `Split order beats full expedite by $${Math.max(0, (scenarios.expedite.cost - scenarios.split.cost)).toLocaleString()}`],
    ["00:12", "Review", "Human approval required for alternate supplier"]
  ];

  return (
    <div className="timeline" aria-label="Live agent timeline">
      {events.map((event, index) => (
        <article key={event[1]} className={classNames("timeline-event", active && index < step && "done")}>
          <span>{event[0]}</span>
          <strong>{event[1]}</strong>
          <p>{active && index < step ? event[2] : "Queued"}</p>
        </article>
      ))}
    </div>
  );
}

function ReadinessComparison({ active, selected, scenarios }) {
  return (
    <div className="comparison" aria-label="Readiness and cost comparison">
      {Object.entries(scenarios).map(([key, item]) => (
        <article key={key} className={classNames("compare-card", selected === key && "selected")}>
          <div className="compare-head">
            <strong>{item.label}</strong>
            <span>{active ? item.risk : "standby"}</span>
          </div>
          <div className="mini-bars">
            <div>
              <span>Readiness</span>
              <div className="mini-bar"><i style={{ width: `${item.readiness}%` }} /></div>
              <em>{item.readiness}%</em>
            </div>
            <div>
              <span>Cost</span>
              <div className="mini-bar cost"><i style={{ width: `${Math.min(100, item.cost / 100)}%` }} /></div>
              <em>${item.cost.toLocaleString()}</em>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function EvidenceStrip({ shock, signalCount, signalSource, affected, score, analystSource }) {
  const signalLabel = signalSource === "live" ? "Live news" : shock || signalCount ? "Fallback signals" : "Monitoring";
  const signalDetail = signalSource === "live"
    ? `${signalCount} third-party articles loaded`
    : "Stable source for judge reliability";
  const items = [
    ["Input", "BOM rows", `${affected?.partId ?? "Part"} selected from structured CSV`],
    ["Signal", signalLabel, signalDetail],
    ["Model", "Deterministic", `Risk score ${score}/100 from inventory, lead time, origin, dependency`],
    ["AI", analystSource === "openai" ? "OpenAI brief" : "Analyst ready", "LLM explains the risk; rules control the score"]
  ];

  return (
    <div className="evidence-strip" aria-label="Evidence and system guarantees">
      {items.map((item) => (
        <article key={item[0]}>
          <span>{item[0]}</span>
          <strong>{item[1]}</strong>
          <p>{item[2]}</p>
        </article>
      ))}
    </div>
  );
}

export function App() {
  const [bomCsv, setBomCsv] = useState(sampleCsv);
  const [bomRows, setBomRows] = useState(() => parseCsv(sampleCsv));
  const [shock, setShock] = useState(false);
  const [scenario, setScenario] = useState("split");
  const [approved, setApproved] = useState(false);
  const [agentStep, setAgentStep] = useState(0);
  const [csvError, setCsvError] = useState("");
  const [liveSignals, setLiveSignals] = useState([]);
  const [signalStatus, setSignalStatus] = useState("Mock signal feed ready.");
  const [signalSource, setSignalSource] = useState("idle");
  const [signalLoading, setSignalLoading] = useState(false);
  const [analystBrief, setAnalystBrief] = useState("Run the analyst after loading signals or injecting a shock. The deterministic risk engine controls the numbers; the AI layer explains the operating decision.");
  const [analystSource, setAnalystSource] = useState("idle");
  const [analystLoading, setAnalystLoading] = useState(false);

  const analysis = useMemo(() => analyzeBom(bomRows, shock), [bomRows, shock]);
  const selectedScenario = analysis.scenarios[scenario];
  const activeSignals = shock ? (liveSignals.length ? liveSignals : shockSignals) : idleSignals;
  const readiness = selectedScenario.readiness;
  const delayRisk = shock ? `${analysis.score}%` : "31%";
  const stockoutRisk = shock ? (analysis.score >= 70 ? "Critical" : "High") : "Watching";

  function analyzeInput() {
    try {
      const rows = parseCsv(bomCsv);
      if (!rows.length) throw new Error("No BOM rows found.");
      setBomRows(rows);
      setCsvError("");
      setApproved(false);
    } catch (error) {
      setCsvError(error.message || "Could not parse BOM CSV.");
    }
  }

  function injectShock() {
    analyzeInput();
    setShock(true);
    setApproved(false);
    setAgentStep(0);
    [0, 1, 2, 3].forEach((_, index) => {
      window.setTimeout(() => setAgentStep(index + 1), 380 * (index + 1));
    });
  }

  function reset() {
    setShock(false);
    setApproved(false);
    setAgentStep(0);
    setScenario("split");
  }

  function runJudgeDemo() {
    const sampleRows = parseCsv(sampleCsv);
    setBomCsv(sampleCsv);
    setBomRows(sampleRows);
    setCsvError("");
    setShock(true);
    setApproved(false);
    setScenario("split");
    setAgentStep(0);
    [0, 1, 2, 3].forEach((_, index) => {
      window.setTimeout(() => setAgentStep(index + 1), 380 * (index + 1));
    });
    window.setTimeout(() => setScenario("ignore"), 2100);
    window.setTimeout(() => setScenario("expedite"), 3100);
    window.setTimeout(() => setScenario("split"), 4100);
    window.setTimeout(() => setApproved(true), 5100);
  }

  async function fetchLiveSignals() {
    setSignalLoading(true);
    setSignalStatus("Fetching live trade signals from GDELT...");
    try {
      const response = await fetch("/api/live-signals");
      if (!response.ok) throw new Error(`Signal endpoint returned ${response.status}`);
      const data = await response.json();
      const articles = Array.isArray(data.articles) ? data.articles.slice(0, 3) : [];
      if (!articles.length) throw new Error("No signal articles returned.");
      setSignalSource(data.source === "live" ? "live" : "fallback");
      setLiveSignals(articles.map((article) => [
        article.title || "Live trade signal",
        article.domain || "GDELT",
        `Seen ${article.seendate || "recently"} via ${article.sourcecountry || "global"} source.`,
        data.source === "live" ? "live" : "fallback"
      ]));
      setSignalStatus(data.source === "live"
        ? `Loaded ${articles.length} live GDELT trade signals.`
        : `Live source unavailable; loaded ${articles.length} stable fallback signals for judging reliability.`);
    } catch (error) {
      setSignalSource("fallback");
      setLiveSignals([]);
      setSignalStatus(`Live fetch failed; using stable mock signals. ${error.message || ""}`.trim());
    } finally {
      setSignalLoading(false);
    }
  }

  async function generateAnalystBrief() {
    if (!shock) injectShock();
    setAnalystLoading(true);
    setAnalystBrief("Generating analyst brief...");

    try {
      const payload = {
        build: "UIUC Drone Build",
        bomRows,
        activeSignals,
        selectedScenario: scenario,
        analysis: {
          score: analysis.score,
          affected: analysis.affected,
          scenarios: analysis.scenarios,
          decisions: analysis.decisions
        }
      };

      const response = await fetch("/api/analyst-brief", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) throw new Error(`Analyst endpoint returned ${response.status}`);
      const data = await response.json();
      setAnalystSource(data.source || "unknown");
      setAnalystBrief(data.brief || "No analyst brief returned.");
    } catch (error) {
      setAnalystSource("client-fallback");
      setAnalystBrief(`Analyst fallback: ${error.message || "request failed"}\n\nMC-42 is the highest-risk part because inventory is below required quantity, lead time exceeds the build window, and the dependency blocks flight control. Split ordering protects the demo-critical quantity while keeping budget pressure below full expedite.`);
    } finally {
      setAnalystLoading(false);
    }
  }

  const agents = useMemo(() => {
    const part = analysis.affected;
    return [
      ["Signal Sentinel", `Detected supplier delay and tariff uncertainty affecting ${part?.country ?? "supplier"} sourcing.`, "0.87"],
      ["BOM Impact", `${part?.partId ?? "Part"} blocks ${part?.dependency ?? "the build"} and has ${part?.gap ?? 0} units of shortage.`, "0.91"],
      ["Risk Engine", `Deterministic risk score: ${analysis.score}/100 from inventory gap, lead time, country, and dependency criticality.`, "1.00"],
      ["Risk Debate", `Best plan keeps readiness at ${analysis.scenarios.split.readiness}% with $${analysis.scenarios.split.cost.toLocaleString()} expected cost.`, "0.82"]
    ];
  }, [analysis]);

  const supplierEmail = useMemo(() => {
    const part = analysis.affected;
    if (!shock || !part) {
      return `Subject: Monitoring build supply status

No supplier action has been triggered yet.

Procurement War Room is watching:
- BOM inventory coverage
- supplier lead time
- tariff exposure
- port delay`;
    }

    return `Subject: Confirm ${part.partId} ship date and origin docs

Hi ${part.supplier},

We are preparing a demo-critical build and need confirmation on:
1. Earliest ship date for ${Math.max(1, part.gap)} ${part.name} units
2. Certificate of origin
3. Air freight option for emergency quantity
4. Any substitute part with identical specs

Please reply within 12 hours so we can lock the procurement plan.`;
  }, [analysis, shock]);

  const memo = useMemo(() => {
    const part = analysis.affected;
    if (!shock || !part) {
      return `Status: Monitoring

No human approval is required yet.

Paste or edit a BOM CSV, then inject a supply shock to run the risk engine.`;
    }

    if (approved) {
      return `APPROVED PROCUREMENT PLAN

Action:
Split ${part.partId} sourcing across ${part.supplier} and an alternate supplier.

Execution:
- Air freight emergency ${part.name} units
- Place current-supplier order for confirmed quantity
- Place alternate-supplier order for the gap
- Run incoming inspection before ${part.dependency.toLowerCase()} integration

Expected result:
Readiness improves from ${analysis.scenarios.ignore.readiness}% ignored to ${analysis.scenarios.split.readiness}% protected.`;
    }

    return `Decision: Split ${part.partId} sourcing plan

Reason:
The current supply shock creates a ${analysis.score}% build-risk score. A split order protects demo-critical quantity while limiting budget impact to approximately $${analysis.scenarios.split.cost.toLocaleString()}.

Human checkpoint:
Approve alternate supplier only after incoming inspection passes.`;
  }, [analysis, approved, shock]);

  return (
    <div>
      <nav>
        <div className="brand">
          <span>Fluxa</span>
          <small>Procurement War Room</small>
        </div>
        <div className="nav-copy">CacheHacks Software Track</div>
      </nav>

      <header className="hero">
        <section className="hero-copy">
          <span className="eyebrow">AI command center for supply shocks</span>
          <h1>Protect hardware builds before supply shocks break them.</h1>
          <p>
            A working procurement cockpit that parses a BOM, scores risk with deterministic math,
            simulates options, and generates the action pack.
          </p>
          <div className="war-room-status">
            <span className={classNames("status-dot", shock && "hot")} />
            <strong>{shock ? `Build at risk: ${analysis.affected?.partId}` : "Monitoring build-critical supply chain"}</strong>
            <em>{shock ? `${analysis.score}/100 risk score` : "News signals + AI analyst ready"}</em>
          </div>
          <div className="hero-actions">
            <button onClick={injectShock}>
              <Play size={18} />
              {shock ? "Re-run agents" : "Inject supply shock"}
            </button>
            <button className="ghost" onClick={fetchLiveSignals}>
              <Zap size={18} />
              {signalLoading ? "Fetching..." : "Fetch live signals"}
            </button>
            <button className="ghost" onClick={generateAnalystBrief}>
              <Lightbulb size={18} />
              {analystLoading ? "Thinking..." : "Generate analyst brief"}
            </button>
            <button className="ghost" onClick={runJudgeDemo}>
              <Wand2 size={18} />
              Run judge demo
            </button>
            <button className="ghost" onClick={reset}>
              <RotateCcw size={18} />
              Reset
            </button>
          </div>
        </section>

        <aside className="build-card">
          <div className="card-kicker">
            <Activity size={16} />
            Active Build Risk
          </div>
          <h2>{analysis.affected?.partId ?? "Part"} · {analysis.affected?.name ?? "Build component"}</h2>
          <p>{analysis.affected?.dependency ?? "Build"} dependency across {bomRows.length} BOM rows for customer pilot readiness.</p>
          <div className="metrics">
            <Metric label="Inventory" value={`${analysis.affected?.inventory ?? 0} / ${analysis.affected?.required ?? 0}`} />
            <Metric label="Stockout risk" value={stockoutRisk} tone={shock ? "bad" : "warn"} />
            <Metric label="Build risk score" value={delayRisk} tone={shock ? "bad" : "warn"} />
            <Metric label="Demo readiness" value={`${readiness}%`} tone={readiness > 75 ? "good" : "bad"} />
          </div>
        </aside>
      </header>

      <main>
        <EvidenceStrip shock={shock} signalCount={liveSignals.length} signalSource={signalSource} affected={analysis.affected} score={analysis.score} analystSource={analystSource} />

        <section className="input-panel panel">
          <div className="panel-title">
            <TableProperties size={18} />
            <div>
              <span>Live Input</span>
              <h2>BOM CSV risk source</h2>
            </div>
          </div>
          <textarea
            aria-label="BOM CSV input"
            value={bomCsv}
            onChange={(event) => setBomCsv(event.target.value)}
            spellCheck="false"
          />
          <div className="input-actions">
            <button onClick={analyzeInput}>Analyze BOM</button>
            <button className="ghost" onClick={() => {
              setBomCsv(sampleCsv);
              setBomRows(parseCsv(sampleCsv));
              setCsvError("");
            }}>
              Load sample BOM
            </button>
            {csvError && <span className="error-text">{csvError}</span>}
          </div>
        </section>

        <section className="cockpit">
          <section className="panel">
            <div className="panel-title">
              <AlertTriangle size={18} />
              <div>
                <span>Signal Feed</span>
                <h2>{shock ? "Supply shock detected" : "Monitoring supply surface"}</h2>
              </div>
            </div>
            <div className="feed-toolbar">
              <span>{signalSource === "live" ? "Third-party evidence loaded" : "Demo-stable signal source"}</span>
              <button className="micro-button" onClick={fetchLiveSignals}>
                <DatabaseZap size={14} />
                Refresh
              </button>
            </div>
            <div className="feed">
              {activeSignals.map((signal) => (
                <SignalCard key={signal[0]} signal={signal} active={shock} />
              ))}
            </div>
            <div className="source-note">{signalStatus}</div>
          </section>

          <section className="panel wide">
            <div className="panel-title">
              <Factory size={18} />
              <div>
                <span>BOM Impact</span>
                <h2>Critical dependency graph</h2>
              </div>
            </div>
            <SupplyRouteMap active={shock} affected={analysis.affected} />
            <AgentTimeline active={shock} step={agentStep} affected={analysis.affected} scenarios={analysis.scenarios} />
            <div className="bom-grid">
              {analysis.scored.map((part) => (
                <article key={part.partId} className={classNames("part", shock && part.partId === analysis.affected?.partId && "risk")}>
                  <strong>{part.name}</strong>
                  <span>{part.dependency}</span>
                  <p>{part.inventory} / {part.required}</p>
                  <em>{shock && part.partId === analysis.affected?.partId ? `Risk ${part.riskScore}` : part.country}</em>
                </article>
              ))}
            </div>
            <div className="agent-trace">
              {agents.map((agent, index) => (
                <article key={agent[0]} className={classNames("agent", index < agentStep && "done")}>
                  <strong>{agent[0]}</strong>
                  <p>{index < agentStep ? agent[1] : "Waiting for upstream signal..."}</p>
                  <span>{index < agentStep ? agent[2] : "--"}</span>
                </article>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-title">
              <ShieldCheck size={18} />
              <div>
                <span>Decision Engine</span>
                <h2>{shock ? "Recommended plan" : "Awaiting shock"}</h2>
              </div>
            </div>
            <div className="decision-list">
              {(shock ? analysis.decisions : [["No active intervention", "The system is monitoring supplier, tariff, freight, and inventory signals."]]).map((decision) => (
                <article key={decision[0]} className="decision">
                  <strong>{decision[0]}</strong>
                  <p>{decision[1]}</p>
                </article>
              ))}
            </div>

            <div className="scenario-tabs">
              {Object.entries(analysis.scenarios).map(([key, value]) => (
                <button
                  key={key}
                  className={scenario === key ? "selected" : "ghost"}
                  onClick={() => setScenario(key)}
                >
                  {value.label}
                </button>
              ))}
            </div>

            <article className="simulator">
              <strong>{selectedScenario.label}</strong>
              <p>{selectedScenario.summary}</p>
              <div className="bar-row">
                <span>Demo readiness</span>
                <span>{readiness}%</span>
              </div>
              <ProgressBar value={readiness} tone={readiness > 75 ? "good-fill" : "bad-fill"} />
              <div className="bar-row">
                <span>Budget pressure</span>
                <span>${selectedScenario.cost.toLocaleString()}</span>
              </div>
              <ProgressBar value={Math.min(100, selectedScenario.cost / 100)} tone="warn-fill" />
            </article>
            <ReadinessComparison active={shock} selected={scenario} scenarios={analysis.scenarios} />

            <article className="decision-log">
              <strong>Decision log</strong>
              <p>{approved ? `Approved split-order plan for ${analysis.affected?.partId}. Supplier email and project memo are ready.` : "Awaiting human approval. The system recommends, but the operator commits the action."}</p>
            </article>

            <button onClick={() => {
              if (!shock) injectShock();
              setApproved(true);
            }}>
              <CheckCircle2 size={18} />
              Approve plan
            </button>
          </section>
        </section>

        <section className="execution-grid">
          <section className="panel analyst-panel">
            <div className="panel-title">
              <Lightbulb size={18} />
              <div>
                <span>{analystSource === "openai" ? "OpenAI Analyst" : "Analyst Brief"}</span>
                <h2>Procurement reasoning</h2>
              </div>
            </div>
            <pre>{analystBrief}</pre>
            <button className="ghost" onClick={generateAnalystBrief}>
              <Lightbulb size={18} />
              {analystLoading ? "Generating..." : "Regenerate analyst brief"}
            </button>
          </section>

          <section className="panel">
            <div className="panel-title">
              <Mail size={18} />
              <div>
                <span>Execution Pack</span>
                <h2>Supplier email</h2>
              </div>
            </div>
            <pre>{supplierEmail}</pre>
          </section>

          <section className="panel">
            <div className="panel-title">
              <ClipboardCheck size={18} />
              <div>
                <span>Human Approval</span>
                <h2>Project memo</h2>
              </div>
            </div>
            <pre>{memo}</pre>
          </section>

          <section className="panel pitch-panel">
            <div className="panel-title">
              <FileText size={18} />
              <div>
                <span>Judge Story</span>
                <h2>Why this is a business</h2>
              </div>
            </div>
            <p>
              Hardware teams and labs already track parts in spreadsheets, but they do not have a live
              system that turns supplier, tariff, and shipping shocks into procurement decisions. This
              prototype proves the loop from real BOM input to action.
            </p>
            <div className="thesis">
              <Zap size={18} />
              <span>Signal overload {"->"} missed part risk {"->"} build delay. Procurement War Room reduces decision latency.</span>
            </div>
          </section>
        </section>
      </main>
    </div>
  );
}
