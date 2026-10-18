"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type View = "home" | "request" | "matches" | "tracker" | "merchant" | "ops";
type Scenario = "success" | "no-match" | "photo-reject" | "courier-delay" | "refund" | "block";
type Persona = "shopper" | "merchant" | "ops";
type Draft = {
  recipient: string;
  interests: string;
  occasion: string;
  budget: string;
  delivery: string;
  tone: string;
};
type Gift = {
  id: string;
  maker: string;
  title: string;
  description: string;
  priceCents: number;
  icon: string;
  color: string;
  match: number;
};

const navigation: Array<[View, string]> = [
  ["home", "Discover"],
  ["request", "Request"],
  ["matches", "Matches"],
  ["tracker", "Track"],
  ["merchant", "Merchant"],
  ["ops", "Ops"]
];

const scenarios: Array<{ id: Scenario; label: string; view: View; persona: Persona }> = [
  { id: "success", label: "Happy path", view: "home", persona: "shopper" },
  { id: "no-match", label: "No match", view: "matches", persona: "shopper" },
  { id: "photo-reject", label: "Photo rejected", view: "merchant", persona: "merchant" },
  { id: "courier-delay", label: "Courier delay", view: "tracker", persona: "shopper" },
  { id: "refund", label: "Refund", view: "ops", persona: "ops" },
  { id: "block", label: "Safety block", view: "ops", persona: "ops" }
];

const gifts: Gift[] = [
  {
    id: "indigo",
    maker: "Juniper Clay House",
    title: "Indigo morning ritual",
    description: "Hand-thrown cobalt pour-over set with locally roasted beans.",
    priceCents: 9600,
    icon: "◒",
    color: "blue",
    match: 97
  },
  {
    id: "garden",
    maker: "Field Note Studio",
    title: "Little blue garden",
    description: "Sculptural planter, peperomia, and a letterpress care card.",
    priceCents: 8200,
    icon: "✦",
    color: "green",
    match: 93
  },
  {
    id: "sunday",
    maker: "Common Table",
    title: "Slow Sunday set",
    description: "Citrus preserve, linen napkins, and a hand-painted serving spoon.",
    priceCents: 11800,
    icon: "⌁",
    color: "rust",
    match: 89
  }
];

const initialDraft: Draft = {
  recipient: "Maya, my design-obsessed sister",
  interests: "Ceramics, tiny rituals, and anything in a really good blue.",
  occasion: "Birthday",
  budget: "$75–$120",
  delivery: "Saturday · 5–7 PM",
  tone: "Playful & personal"
};

function formatMoney(cents: number) {
  return "$" + (cents / 100).toFixed(2);
}

function totals(itemCents: number) {
  const curationCents = 900;
  const deliveryCents = 1200;
  const taxableCents = itemCents + curationCents + deliveryCents;
  const taxCents = Math.round((taxableCents * 875) / 10000);
  return { curationCents, deliveryCents, taxCents, totalCents: taxableCents + taxCents };
}

function Fees({ itemCents }: { itemCents: number }) {
  const value = totals(itemCents);
  const rows = [
    ["Gift", itemCents],
    ["Curation", value.curationCents],
    ["Local delivery", value.deliveryCents],
    ["Demo tax", value.taxCents],
    ["Total", value.totalCents]
  ] as const;

  return (
    <dl className="fees" aria-label="Price breakdown">
      {rows.map(([label, cents]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{formatMoney(cents)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Pill({ children, tone = "" }: { children: ReactNode; tone?: string }) {
  return <span className={"pill " + tone}>{children}</span>;
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="metric">
      <b>{value}</b>
      <small>{label}</small>
    </div>
  );
}

function Home({ go }: { go: (view: View) => void }) {
  return (
    <main id="main-content" tabIndex={-1}>
      <section className="hero">
        <div>
          <p className="eyebrow">A Saturday birthday, solved</p>
          <h1>A gift that feels found, not fetched.</h1>
          <p>Tell us who they are. Nearby makers propose thoughtful gifts. We wrap and deliver today.</p>
          <div className="actions">
            <button className="primary" onClick={() => go("request")}>Start a gift request ↗</button>
            <button className="link" onClick={() => go("matches")}>Browse today&apos;s finds →</button>
          </div>
          <small>✦ Curated by humans　✦ Independent shops　✦ Same-day delivery</small>
        </div>
        <aside aria-label="Featured gift composition">
          <i>NG</i>
          <article>
            <small>FOR MAYA</small>
            <p>Something blue for slow, beautiful mornings.</p>
            <small>WITH LOVE, ALEX</small>
          </article>
          <label>● Arrives Saturday by 5:35</label>
        </aside>
      </section>
      <section className="proof" aria-label="Service highlights">
        <h2>Thoughtful on a deadline.</h2>
        <Metric value="42 min" label="average match" />
        <Metric value="4.9/5" label="recipient delight" />
        <Metric value="68%" label="stays nearby" />
      </section>
      <section className="how">
        <p className="eyebrow">The opposite of endless scrolling</p>
        <h2>Three small steps. One very good gift.</h2>
        <div>
          {["Describe your person", "Meet your matches", "Make their day"].map((label, index) => (
            <article key={label}>
              <small>0{index + 1}</small>
              <b aria-hidden="true">✦</b>
              <h3>{label}</h3>
              <p>A few human details become gifts that can arrive on time.</p>
            </article>
          ))}
        </div>
      </section>
      <section className="quote">
        <b aria-hidden="true">J</b>
        <blockquote>
          “A good gift carries the fingerprints of the place it came from.”
          <cite>Jun Park · Juniper Clay House</cite>
        </blockquote>
      </section>
    </main>
  );
}

function RequestWizard({
  draft,
  setDraft,
  done
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
  done: () => void;
}) {
  const [step, setStep] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  const update = (key: keyof Draft, value: string) => setDraft({ ...draft, [key]: value });

  return (
    <main id="main-content" className="wizard" tabIndex={-1}>
      <aside>
        <p className="eyebrow">Gift request</p>
        <h2>A few details. No perfect answers.</h2>
        {["Their world", "The moment", "Your note"].map((label, index) => (
          <p className={step === index + 1 ? "on" : ""} key={label}>
            0{index + 1}　{label}
          </p>
        ))}
      </aside>
      <section>
        <p className="eyebrow">Step {step} of 3</p>
        <h1 ref={heading} tabIndex={-1}>
          {["Who are we celebrating?", "Set the shape of the gift.", "How should it feel?"][step - 1]}
        </h1>
        {step === 1 && (
          <>
            <label>
              Recipient
              <input value={draft.recipient} onChange={(event) => update("recipient", event.target.value)} />
            </label>
            <label>
              What are they into?
              <textarea rows={5} value={draft.interests} onChange={(event) => update("interests", event.target.value)} />
            </label>
          </>
        )}
        {step === 2 && (
          <>
            <label>
              Occasion
              <select value={draft.occasion} onChange={(event) => update("occasion", event.target.value)}>
                <option>Birthday</option>
                <option>Thank you</option>
                <option>Just because</option>
              </select>
            </label>
            <label>
              Budget
              <select value={draft.budget} onChange={(event) => update("budget", event.target.value)}>
                <option>$40–$75</option>
                <option>$75–$120</option>
                <option>$100–$160</option>
              </select>
            </label>
            <label>
              Delivery
              <input value={draft.delivery} onChange={(event) => update("delivery", event.target.value)} />
            </label>
            <p className="notice good">● 18 nearby makers are available.</p>
          </>
        )}
        {step === 3 && (
          <fieldset>
            <legend>Message tone</legend>
            {["Playful & personal", "Warm & understated", "Tender & useful"].map((tone) => (
              <label className="radio" key={tone}>
                <input
                  type="radio"
                  name="tone"
                  checked={draft.tone === tone}
                  onChange={() => update("tone", tone)}
                />
                {tone}
              </label>
            ))}
          </fieldset>
        )}
        <div className="wizard-actions">
          <button className="link" disabled={step === 1} onClick={() => setStep(step - 1)}>← Back</button>
          <button className="primary" onClick={() => step < 3 ? setStep(step + 1) : done()}>
            {step === 3 ? "Find matches" : "Continue"} ↗
          </button>
        </div>
      </section>
    </main>
  );
}

function Matches({
  mode,
  draft,
  choose
}: {
  mode: Scenario;
  draft: Draft;
  choose: (gift: Gift) => void;
}) {
  const [extended, setExtended] = useState(false);
  const budgetValues = draft.budget.match(/\d+/g) || [];
  const budgetMaxCents = Number(budgetValues[budgetValues.length - 1] || 0) * 100;

  if (mode === "no-match") {
    return (
      <main id="main-content" className="empty" tabIndex={-1}>
        <b aria-hidden="true">⌁</b>
        <p className="eyebrow">No confident matches yet</p>
        <h1>We couldn&apos;t find the right gift nearby.</h1>
        <p>The available inventory did not satisfy this brief and delivery window together.</p>
        {extended ? (
          <p className="notice good" role="status">Search widened to tomorrow. We&apos;ll notify Alex when a strong match appears.</p>
        ) : (
          <button className="primary" onClick={() => setExtended(true)}>Extend search to tomorrow ↗</button>
        )}
        <small>No card was charged. Personal details remain private.</small>
      </main>
    );
  }

  return (
    <main id="main-content" className="page" tabIndex={-1}>
      <div className="title">
        <div>
          <p className="eyebrow">3 nearby finds</p>
          <h1>Made for {draft.recipient.split(",")[0]}.</h1>
        </div>
        <aside>
          <b>YOUR BRIEF</b>
          <p>{draft.occasion} · {draft.budget}</p>
          <small>{draft.interests}</small>
        </aside>
      </div>
      <div className="gifts">
        {gifts.map((gift, index) => {
          const overBudget = budgetMaxCents > 0 && gift.priceCents > budgetMaxCents;
          const overageCents = Math.max(0, gift.priceCents - budgetMaxCents);
          return (
            <article key={gift.id} className={overBudget ? "over-budget" : ""}>
              <div className={"gift-art " + gift.color}>
                <small>0{index + 1}</small>
                <i>{gift.icon}</i>
                <Pill tone="light">{gift.match}% match</Pill>
              </div>
              <section>
                <p className="eyebrow">{gift.maker}</p>
                <h2>{gift.title}</h2>
                <p>{gift.description}</p>
                <Pill tone={overBudget ? "warn" : ""}>
                  {overBudget ? "Over budget by " + formatMoney(overageCents) : "0.8 mi · ready today"}
                </Pill>
                <div className="offer-actions">
                  <Fees itemCents={gift.priceCents} />
                  <button
                    className="primary"
                    disabled={overBudget}
                    title={overBudget ? "Choose a higher budget to select this gift" : undefined}
                    onClick={() => choose(gift)}
                  >
                    {overBudget ? "Outside your budget" : "Choose this gift ↗"}
                  </button>
                </div>
              </section>
            </article>
          );
        })}
      </div>
    </main>
  );
}

function Tracker({ mode, gift, draft }: { mode: Scenario; gift: Gift; draft: Draft }) {
  const blocked = mode === "block";
  const [stage, setStage] = useState(mode === "courier-delay" ? 2 : 1);
  const steps = ["Confirmed", "Preparing", "Out for delivery", "Delivered"];

  return (
    <main id="main-content" className="page" tabIndex={-1}>
      <div className="title">
        <h1>A beautiful handoff, already in motion.</h1>
        <Pill tone={blocked ? "danger" : mode === "courier-delay" ? "warn" : "ok"}>
          {blocked ? "Paused for review" : mode === "courier-delay" ? "● New ETA 6:10 PM" : "● On schedule"}
        </Pill>
      </div>
      {blocked && (
        <p className="notice danger" role="alert">
          <b>Safety review in progress.</b> Tracking and ETA are hidden until an operator clears the order.
        </p>
      )}
      {mode === "courier-delay" && (
        <p className="notice warn"><b>Courier delay:</b> Rain added 35 minutes. The recipient sees only the revised ETA.</p>
      )}
      <div className="tracking">
        <section aria-label="Public order timeline">
          <h2>{gift.title}</h2>
          <p>{gift.maker} → {draft.recipient.split(",")[0]}</p>
          {blocked ? (
            <div className="blocked-panel">Timeline unavailable while this order is paused.</div>
          ) : (
            <>
              {steps.map((label, index) => (
                <button
                  className={index < stage ? "done" : index === stage ? "on" : ""}
                  onClick={() => setStage(index)}
                  key={label}
                  aria-current={index === stage ? "step" : undefined}
                >
                  <i>{index < stage ? "✓" : index + 1}</i>
                  <span><b>{label}</b><small>{["Gift confirmed.", "Maker preparing.", "On its way.", "Delivered with care."][index]}</small></span>
                </button>
              ))}
              <button className="link" disabled={stage === 3} onClick={() => setStage(Math.min(3, stage + 1))}>
                Advance demo →
              </button>
            </>
          )}
        </section>
        <aside>
          <h2>Transparent total</h2>
          <Fees itemCents={gift.priceCents} />
          <blockquote>
            <small>Card tone: {draft.tone}</small><br />
            {draft.recipient.split(",")[0]} — here&apos;s to slow mornings. Love, Alex
          </blockquote>
        </aside>
      </div>
    </main>
  );
}

function Merchant({ mode }: { mode: Scenario }) {
  const needsRetake = mode === "photo-reject";
  const [retaken, setRetaken] = useState(!needsRetake);
  const [sent, setSent] = useState(false);

  return (
    <main id="main-content" className="dash" tabIndex={-1}>
      <div className="title">
        <div><p className="eyebrow">Merchant studio</p><h1>Good afternoon, Nico.</h1></div>
        <button className="secondary" disabled title="Inventory editor is not included in this demo">Add offering ＋</button>
      </div>
      {needsRetake && !retaken && (
        <div className="notice warn" role="alert">
          <b>Photo rejected.</b> An address label was visible. Retake it before proposing this gift.
          <button className="secondary" onClick={() => setRetaken(true)}>Upload safe retake</button>
        </div>
      )}
      <div className="metrics">
        <Metric value="$2,480" label="October sales" />
        <Metric value="14" label="gifts fulfilled" />
        <Metric value="4.96" label="rating" />
        <Metric value="6" label="pieces ready" />
      </div>
      <div className="merchant-grid">
        <section>
          <Pill tone="gold">New request</Pill>
          <h2>A blue ritual for Maya</h2>
          <blockquote>“She loves ceramics, tiny rituals, and a really good blue.”</blockquote>
          {sent ? (
            <p className="notice good" role="status">✓ Proposal sent.</p>
          ) : (
            <button className="primary" disabled={!retaken} onClick={() => setSent(true)}>
              {retaken ? "Propose indigo set ↗" : "Retake required before proposal"}
            </button>
          )}
        </section>
        <section>
          <h2>Fulfillment queue</h2>
          <div className="queue">
            <span>3:20　Indigo morning ritual</span>
            <b>{retaken ? "Proposal controls above" : "Retake required"}</b>
          </div>
          <div className="queue muted-row">
            <span>4:45　Speckled bowl</span>
            <b>Completed</b>
          </div>
        </section>
      </div>
    </main>
  );
}

function Ops({ mode }: { mode: Scenario }) {
  const [assigned, setAssigned] = useState(false);
  const blocked = mode === "block";

  return (
    <main id="main-content" className="dash ops" tabIndex={-1}>
      <div className="title">
        <div><p className="eyebrow">Operations · Bay Area</p><h1>Today at a glance.</h1></div>
        <Pill tone={blocked ? "danger" : "ok"}>{blocked ? "1 order paused" : "● 2:22 PM"}</Pill>
      </div>
      {mode === "refund" && <p className="notice warn"><b>Refund:</b> NG-2402 has a duplicate $21 charge. Approval is queued.</p>}
      {blocked && (
        <p className="notice danger" role="alert">
          <b>Safety block:</b> NG-2401 is paused. ETA, recipient, merchant, and dispatch controls are hidden pending review.
        </p>
      )}
      <div className="metrics dark">
        <Metric value="24" label="orders today" />
        <Metric value="96%" label="within promise" />
        <Metric value="38m" label="match time" />
        <Metric value={blocked ? "1" : "2"} label={blocked ? "safety hold" : "need attention"} />
      </div>
      {blocked ? (
        <section className="blocked-panel">Restricted order details are unavailable. A trained operator must complete review.</section>
      ) : (
        <div className="board">
          <section>
            <p className="eyebrow">Live dispatch</p>
            <h2>Every gift, one next step.</h2>
            {["NG-2406　Juniper → Maya　Preparing", "NG-2405　Common Table → Leo　Courier needed", "NG-2404　Field Note → Sara　In transit"].map((row) => {
              const canAssign = row.includes("2405");
              return (
                <button
                  key={row}
                  disabled={!canAssign || assigned}
                  title={!canAssign ? "Order detail is outside this focused demo" : assigned ? "Courier already assigned" : undefined}
                  onClick={() => canAssign && setAssigned(true)}
                >
                  {row}
                  <b>{canAssign ? assigned ? "Assigned ✓" : "Assign rider →" : "Details unavailable"}</b>
                </button>
              );
            })}
          </section>
          <aside>
            <p className="eyebrow">Attention queue</p>
            <h2>{assigned ? "Rider assigned." : "Two gentle nudges."}</h2>
            <h3>Courier needed</h3>
            <p>{assigned ? "Avery accepted the pickup. ETA remains within promise." : "Three riders nearby. The promise has a 28-minute buffer."}</p>
            <button className="primary" disabled={assigned} onClick={() => setAssigned(true)}>
              {assigned ? "Assigned ✓" : "Assign rider ↗"}
            </button>
          </aside>
        </div>
      )}
    </main>
  );
}

export default function App() {
  const [view, setView] = useState<View>("home");
  const [persona, setPersona] = useState<Persona>("shopper");
  const [scenario, setScenario] = useState<Scenario>("success");
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [selectedGift, setSelectedGift] = useState<Gift>(gifts[0]);
  const [announcement, setAnnouncement] = useState("NearGift demo loaded");

  useEffect(() => {
    const main = document.getElementById("main-content");
    main?.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }, [view, scenario]);

  const go = (next: View) => {
    setView(next);
    setPersona(next === "merchant" ? "merchant" : next === "ops" ? "ops" : "shopper");
    setAnnouncement((navigation.find(([id]) => id === next)?.[1] || next) + " view opened");
  };

  const changePersona = (next: Persona) => {
    setPersona(next);
    go(next === "merchant" ? "merchant" : next === "ops" ? "ops" : "home");
  };

  const changeScenario = (next: Scenario) => {
    const selected = scenarios.find((item) => item.id === next);
    setScenario(next);
    if (selected) {
      setPersona(selected.persona);
      setView(selected.view);
      setAnnouncement(selected.label + " scenario loaded");
    }
  };

  const choose = (gift: Gift) => {
    setSelectedGift(gift);
    go("tracker");
  };

  return (
    <>
      <a className="skip" href="#main-content">Skip to content</a>
      <div className="demo">
        <b>● DEMO · ALL DATA INVENTED</b>
        <label>
          View as
          <select value={persona} onChange={(event) => changePersona(event.target.value as Persona)}>
            <option value="shopper">Shopper · Alex</option>
            <option value="merchant">Merchant · Nico</option>
            <option value="ops">Ops · Jordan</option>
          </select>
        </label>
        <label>
          Scenario
          <select value={scenario} onChange={(event) => changeScenario(event.target.value as Scenario)}>
            {scenarios.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>
      <header>
        <button className="brand" onClick={() => go("home")} aria-label="NearGift home">✦ NearGift</button>
        <nav aria-label="Primary navigation">
          {navigation.map(([id, label]) => (
            <button
              className={view === id ? "active" : ""}
              aria-current={view === id ? "page" : undefined}
              onClick={() => go(id)}
              key={id}
            >
              {label}
            </button>
          ))}
        </nav>
        <button className="primary desktop" onClick={() => go("request")}>Find a gift ↗</button>
      </header>
      <p className="sr-only" aria-live="polite">{announcement}</p>
      {view === "home" && <Home go={go} />}
      {view === "request" && <RequestWizard draft={draft} setDraft={setDraft} done={() => go("matches")} />}
      {view === "matches" && <Matches mode={scenario} draft={draft} choose={choose} />}
      {view === "tracker" && (
        <Tracker
          key={"tracker-" + scenario + "-" + selectedGift.id}
          mode={scenario}
          gift={selectedGift}
          draft={draft}
        />
      )}
      {view === "merchant" && <Merchant key={"merchant-" + scenario} mode={scenario} />}
      {view === "ops" && <Ops key={"ops-" + scenario} mode={scenario} />}
      <footer className="site-footer">
        <b>✦ NearGift</b><p>Good gifts live closer than you think.</p><small>Demo only · All data invented.</small>
      </footer>
    </>
  );
}
