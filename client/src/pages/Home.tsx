/**
 * Design reminder — Quiet Editorial: calm reading-column layout, Navy editorial ink,
 * Electric Blue conversational thread, generous Source Sans readability, and no dashboard chrome.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  History,
  Mic,
  Save,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";

type Step = 1 | 2 | 3 | 4;
type FieldName = "mind" | "helpful" | "context";

type SavedStarter = {
  id: string;
  savedAt: string;
  title: string;
  direction: string;
  starter: string;
  quietWin: string;
};

type SpeechResultLike = { transcript?: string };
type SpeechEventLike = { results: ArrayLike<ArrayLike<SpeechResultLike>> };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const logoUrl = "./assets/ai-doable-logo.jpg";
const historyKey = "aidoable-find-your-voice-saved-starters-v1";

const stepLabels = [
  "A decision I’m thinking about",
  "Something confusing I want to understand",
  "A message or conversation I want help with",
  "An idea I want to turn into a next step",
  "Something else",
];

const quietWinSuggestions: Record<string, string> = {
  "A decision I’m thinking about": "Your Quiet Win might simply be getting clearer about what matters most before you decide.",
  "Something confusing I want to understand": "Your Quiet Win might be understanding one part of it more clearly than you did before.",
  "A message or conversation I want help with": "Your Quiet Win might be finding the words you want to use, or feeling ready to send or say them.",
  "An idea I want to turn into a next step": "Your Quiet Win might be choosing one small next step you’re ready to take.",
  "Something else": "Your Quiet Win might simply be feeling clearer, calmer or more certain about what to do next.",
};

function buildStructuredStarter(direction: string, mind: string, helpful: string, context: string) {
  const blocks = [
    "I’d like to start a useful conversation about something that’s on my mind.",
    `I’m looking for help with:\n${direction}`,
    `Here’s what I’m thinking about:\n${mind.trim()}`,
    `What I’d most like help with:\n${helpful.trim()}`,
  ];

  if (context.trim()) {
    blocks.push(`Some useful context:\n${context.trim()}`);
  }

  blocks.push(
    "How I’d like you to help:\nPlease help me think this through in a natural conversation. Don’t jump straight to a final answer. Start by asking me one useful question. Help me explore this in a way that keeps my own experience, priorities and judgement at the centre.",
  );

  return blocks.join("\n\n");
}

function getSpeechRecognitionConstructor() {
  const browserWindow = window as typeof window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;
}

function formatSavedDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function extractMindFromStarter(starter: string) {
  const block = starter.split("\n\n").find((section) => section.startsWith("Here’s what I’m thinking about:\n"));
  return block?.split("\n").slice(1).join(" ").trim() ?? "";
}

function generateSavedStarterTitle(value: string) {
  let title = value
    .trim()
    .replace(/[.!?…]+$/, "")
    .replace(/^I[’']?m\s+(?:wondering|thinking)\s+(?:whether|if)\s+(?:to\s+)?/i, "")
    .replace(/^I\s+am\s+(?:wondering|thinking)\s+(?:whether|if)\s+(?:to\s+)?/i, "")
    .replace(/^I[’']?m\s+finding\s+it\s+hard\s+to\s+/i, "")
    .replace(/^I\s+am\s+finding\s+it\s+hard\s+to\s+/i, "")
    .replace(/^whether\s+to\s+/i, "")
    .replace(/^should\s+I\s+/i, "")
    .replace(/^can\s+I\s+/i, "");

  const verbForms: Record<string, string> = {
    use: "Using", write: "Writing", send: "Sending", decide: "Deciding", choose: "Choosing", start: "Starting", talk: "Talking", plan: "Planning", share: "Sharing",
  };
  const firstWord = title.split(/\s+/)[0]?.toLowerCase();
  if (firstWord && verbForms[firstWord]) title = title.replace(new RegExp(`^${firstWord}`, "i"), verbForms[firstWord]);

  const words = title.split(/\s+/).filter(Boolean).slice(0, 8);
  while (["and", "or", "but", "with", "to", "for"].includes(words.at(-1)?.toLowerCase() ?? "")) words.pop();
  const shortTitle = words.join(" ");
  return shortTitle ? `${shortTitle.charAt(0).toUpperCase()}${shortTitle.slice(1)}` : "A conversation I want to revisit";
}

export default function Home() {
  const [step, setStep] = useState<Step>(1);
  const [direction, setDirection] = useState("");
  const [mind, setMind] = useState("");
  const [helpful, setHelpful] = useState("");
  const [context, setContext] = useState("");
  const [starter, setStarter] = useState("");
  const [copiedStarter, setCopiedStarter] = useState(false);
  const [copiedContinuation, setCopiedContinuation] = useState("");
  const [savedStarters, setSavedStarters] = useState<SavedStarter[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [homeGuidanceOpen, setHomeGuidanceOpen] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const [activeField, setActiveField] = useState<FieldName | null>(null);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [quietWinSavedId, setQuietWinSavedId] = useState("");
  const [activeQuietWinId, setActiveQuietWinId] = useState("");
  const [quietWinVoiceMessage, setQuietWinVoiceMessage] = useState<{ id: string; message: string } | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const canContinue = step === 2 ? Boolean(direction) : Boolean(mind.trim() && helpful.trim());
  const starterBlocks = useMemo(() => starter.split("\n\n").filter(Boolean), [starter]);
  const quietWinSuggestion = quietWinSuggestions[direction] ?? quietWinSuggestions["Something else"];

  useEffect(() => {
    setSpeechAvailable(Boolean(getSpeechRecognitionConstructor()));

    try {
      const saved = window.localStorage.getItem(historyKey);
      if (saved) {
        const parsed = JSON.parse(saved) as SavedStarter[];
        if (Array.isArray(parsed)) {
          setSavedStarters(parsed.map((item) => ({
            ...item,
            title: item.title?.trim() || generateSavedStarterTitle(extractMindFromStarter(item.starter)),
          })));
        }
      }
    } catch {
      // The core tool remains available even if local storage is unavailable.
    } finally {
      setHistoryReady(true);
    }

    return () => recognitionRef.current?.stop();
  }, []);

  useEffect(() => {
    if (!historyReady) return;
    try {
      window.localStorage.setItem(historyKey, JSON.stringify(savedStarters));
    } catch {
      // A private browser mode or storage limit should not interrupt the tool.
    }
  }, [historyReady, savedStarters]);

  function updateField(field: FieldName, value: string) {
    if (field === "mind") setMind(value);
    if (field === "helpful") setHelpful(value);
    if (field === "context") setContext(value);
  }

  async function copyText(value: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return;
      }
    } catch {
      // Use the compatible fallback below.
    }

    const textArea = document.createElement("textarea");
    textArea.value = value;
    textArea.style.position = "fixed";
    textArea.style.opacity = "0";
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand("copy");
    document.body.removeChild(textArea);
  }

  async function copyStarterAndOpenChatGPT() {
    const copying = copyText(starter);
    window.open("https://chatgpt.com", "_blank", "noopener,noreferrer");
    await copying;
    setCopiedStarter(true);
    window.setTimeout(() => setCopiedStarter(false), 5500);
  }

  async function copyContinuation(phrase: string) {
    await copyText(phrase);
    setCopiedContinuation(phrase);
    window.setTimeout(() => setCopiedContinuation(""), 1500);
  }

  function createStarter() {
    setStarter(buildStructuredStarter(direction, mind, helpful, context));
    setStep(4);
  }

  function startAgain() {
    recognitionRef.current?.stop();
    setDirection("");
    setMind("");
    setHelpful("");
    setContext("");
    setStarter("");
    setVoiceMessage("");
    setStep(1);
  }

  function startDictation(field: FieldName) {
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) return;

    if (activeField) {
      recognitionRef.current?.stop();
      return;
    }

    setVoiceMessage("");
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-AU";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;
    setActiveField(field);

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (transcript) {
        const existing = field === "mind" ? mind : field === "helpful" ? helpful : context;
        updateField(field, `${existing}${existing ? " " : ""}${transcript}`);
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceMessage("Voice input isn’t available right now. You can still type your answer.");
      } else if (event.error !== "aborted") {
        setVoiceMessage("We couldn’t capture that. You can try again or type your answer.");
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      setActiveField(null);
    };

    try {
      recognition.start();
    } catch {
      setActiveField(null);
      setVoiceMessage("Voice input isn’t available right now. You can still type your answer.");
    }
  }

  function stopDictation() {
    recognitionRef.current?.stop();
  }

  function saveCurrentStarter() {
    if (!starter || !direction) return;
    const item: SavedStarter = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      savedAt: new Date().toISOString(),
      title: generateSavedStarterTitle(mind),
      direction,
      starter,
      quietWin: "",
    };
    setSavedStarters((current) => [item, ...current]);
    setHistoryOpen(true);
  }

  function updateQuietWin(id: string, quietWin: string) {
    setSavedStarters((current) => current.map((item) => (item.id === id ? { ...item, quietWin } : item)));
    setQuietWinSavedId(id);
    window.setTimeout(() => setQuietWinSavedId((current) => (current === id ? "" : current)), 1600);
  }

  function updateSavedStarterTitle(id: string, title: string) {
    setSavedStarters((current) => current.map((item) => (item.id === id ? { ...item, title } : item)));
  }

  function startQuietWinDictation(item: SavedStarter) {
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) return;
    if (activeQuietWinId) {
      recognitionRef.current?.stop();
      return;
    }

    setQuietWinVoiceMessage(null);
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-AU";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;
    setActiveQuietWinId(item.id);
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join(" ").trim();
      if (transcript) updateQuietWin(item.id, `${item.quietWin}${item.quietWin ? " " : ""}${transcript}`);
    };
    recognition.onerror = (event) => {
      if (event.error !== "aborted") setQuietWinVoiceMessage({ id: item.id, message: "Voice input isn’t available right now. You can still type your Quiet Win." });
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setActiveQuietWinId("");
    };
    try {
      recognition.start();
    } catch {
      setActiveQuietWinId("");
      setQuietWinVoiceMessage({ id: item.id, message: "Voice input isn’t available right now. You can still type your Quiet Win." });
    }
  }

  function stopQuietWinDictation() {
    recognitionRef.current?.stop();
  }

  function deleteSavedStarter(id: string) {
    setSavedStarters((current) => current.filter((item) => item.id !== id));
  }

  function openSavedStarter(item: SavedStarter) {
    setDirection(item.direction);
    setStarter(item.starter);
    setHistoryOpen(false);
    setStep(4);
  }

  const continuationPhrases = [
    "Can you explain that more simply?",
    "Is there another way to look at this?",
    "That doesn’t quite fit. Here’s what I mean…",
    "Help me find one small next step.",
  ];

  return (
    <main className="app-shell">
      <section className="app-panel" aria-label="Find Your Voice With AI: Conversation Starter">
        <div className="top-rail" aria-hidden="true">
          <div className="progress-track">
            <span className="progress-fill" style={{ width: `${step * 25}%` }} />
          </div>
        </div>

        {step === 1 && (
          <div className="screen welcome-screen" key="welcome">
            <div className="brand-row">
              <img className="ai-doable-logo" src={logoUrl} alt="AI Doable" />
            </div>
            <div className="welcome-body">
              <div className="eyebrow"><span /> Conversation starter</div>
              <h1>Find Your Voice <em>With AI</em></h1>
              <p className="welcome-lede">You don’t need to know the perfect thing to ask.</p>
              <p>Start with what is really on your mind. We’ll help you find a simple way to begin the conversation.</p>
              <p>There’s no right way to do this. Your experience and judgement stay in charge.</p>
            </div>
            <div className="welcome-art" aria-hidden="true">
              <img src="./assets/welcome-reflection.jpg" alt="" />
            </div>
            <button className="primary-button welcome-button" onClick={() => setStep(2)}>
              Begin <ArrowRight aria-hidden="true" />
            </button>
            <button className="welcome-history" onClick={() => setHistoryOpen(true)}><History aria-hidden="true" /> My previous starters</button>
         <section className="welcome-privacy-note" aria-label="Privacy information">
  <p>Your privacy matters</p>
  <span>Your answers stay in this browser unless you choose to copy them into ChatGPT. Saved starters are stored only on this browser and device.</span>
  <span className="welcome-voice-note">If you use voice input, your browser may send your audio to an external speech recognition service to turn it into text. AI Doable doesn't receive or keep your audio.</span>
  <a className="welcome-privacy-link" href="https://aidoable.com/privacy-policy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
</section>
          </div>
        )}

        {step === 2 && (
          <div className="screen choice-screen" key="direction">
            <button className="back-control" onClick={() => setStep(1)}><ArrowLeft aria-hidden="true" /> Back</button>
            <div className="screen-heading">
              <h2>What would you like help with today?</h2>
              <p>Choose the one that feels closest.</p>
            </div>
            <div className="choice-layout">
              <div className="choice-list" role="radiogroup" aria-label="What would you like help with today?">
                {stepLabels.map((label) => {
                  const selected = direction === label;
                  return (
                    <button
                      className={`choice-button ${selected ? "is-selected" : ""}`}
                      key={label}
                      onClick={() => setDirection(label)}
                      role="radio"
                      aria-checked={selected}
                    >
                      <span>{label}</span>
                      <span className="choice-mark" aria-hidden="true">{selected && <Check />}</span>
                    </button>
                  );
                })}
              </div>
              <img className="choice-art" src="./assets/choice-conversation.jpg" alt="" aria-hidden="true" />
            </div>
            <button className="primary-button" onClick={() => setStep(3)} disabled={!canContinue}>
              Next <ArrowRight aria-hidden="true" />
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="screen detail-screen" key="details">
            <button className="back-control" onClick={() => setStep(2)}><ArrowLeft aria-hidden="true" /> Back</button>
            <div className="screen-heading">
              <h2>Tell us a little more</h2>
              <p>Write as you would say it to a thoughtful person. A sentence or two is enough.</p>
            </div>
            <div className="form-stack">
              <div className="field-group">
                <label className="field-label" htmlFor="on-your-mind">
                  <span>What is on your mind?</span>
                  <small>For example: “I’m wondering whether to…” or “I’m finding it hard to…”</small>
                </label>
                <div className="field-input-wrap">
                  <textarea id="on-your-mind" value={mind} onChange={(event) => setMind(event.target.value)} rows={3} />
                  {speechAvailable && <button className={`voice-button ${activeField === "mind" ? "is-listening" : ""}`} onClick={() => startDictation("mind")} aria-label={activeField === "mind" ? "Voice input is listening" : "Speak your answer"} title={activeField === "mind" ? "Voice input is listening" : "Speak your answer"}><Mic aria-hidden="true" /></button>}
                </div>
                {activeField === "mind" && <div className="voice-status" role="status"><span className="listening-dot" aria-hidden="true" /> Listening… <button onClick={stopDictation}><Square aria-hidden="true" /> Stop</button></div>}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="helpful-now">
                  <span>What would be most helpful right now?</span>
                  <small>For example: “I want to get clearer about it,” “I want to understand it,” or “I want to decide on one next step.”</small>
                </label>
                <div className="field-input-wrap">
                  <textarea id="helpful-now" value={helpful} onChange={(event) => setHelpful(event.target.value)} rows={3} />
                  {speechAvailable && <button className={`voice-button ${activeField === "helpful" ? "is-listening" : ""}`} onClick={() => startDictation("helpful")} aria-label={activeField === "helpful" ? "Voice input is listening" : "Speak your answer"} title={activeField === "helpful" ? "Voice input is listening" : "Speak your answer"}><Mic aria-hidden="true" /></button>}
                </div>
                {activeField === "helpful" && <div className="voice-status" role="status"><span className="listening-dot" aria-hidden="true" /> Listening… <button onClick={stopDictation}><Square aria-hidden="true" /> Stop</button></div>}
              </div>

              <div className="field-group">
                <label className="field-label optional-label" htmlFor="important-context">
                  <span>Is there anything important to know? <i>(Optional)</i></span>
                  <small>For example: who is involved, what you’ve already tried, or what matters most to you.</small>
                </label>
                <div className="field-input-wrap">
                  <textarea id="important-context" value={context} onChange={(event) => setContext(event.target.value)} rows={3} />
                  {speechAvailable && <button className={`voice-button ${activeField === "context" ? "is-listening" : ""}`} onClick={() => startDictation("context")} aria-label={activeField === "context" ? "Voice input is listening" : "Speak your answer"} title={activeField === "context" ? "Voice input is listening" : "Speak your answer"}><Mic aria-hidden="true" /></button>}
                </div>
                {activeField === "context" && <div className="voice-status" role="status"><span className="listening-dot" aria-hidden="true" /> Listening… <button onClick={stopDictation}><Square aria-hidden="true" /> Stop</button></div>}
              </div>
              {speechAvailable && <p className="voice-note"><Mic aria-hidden="true" /> Voice typing can occasionally mishear a word, so have a quick check before continuing.</p>}
              {voiceMessage && <p className="voice-message" role="status">{voiceMessage}</p>}
            </div>
            <button className="primary-button" onClick={createStarter} disabled={!canContinue}>
              Create my conversation starter <ArrowRight aria-hidden="true" />
            </button>
          </div>
        )}

        {step === 4 && (
          <div className="screen outcome-screen" key="outcome">
            <div className="outcome-top-actions">
              <button className="back-control" onClick={() => setStep(3)}><ArrowLeft aria-hidden="true" /> Back</button>
              <button className="history-trigger" onClick={() => setHistoryOpen(true)}><History aria-hidden="true" /> My previous starters</button>
            </div>
            <div className="screen-heading outcome-heading">
              <h2>Here’s a good place to begin</h2>
              <p>This isn’t a perfect prompt. It’s simply the start of a useful conversation.</p>
            </div>

            <div className="starter-card">
              {starterBlocks.map((block, index) => {
                const [label, ...content] = block.split("\n");
                return (
                  <div className="starter-block" key={`${label}-${index}`}>
                    <p className="starter-label">{label}</p>
                    {content.length > 0 && <p className="starter-value">{content.join("\n")}</p>}
                  </div>
                );
              })}
            </div>
            <div className="outcome-actions">
              <button className={`copy-button copy-and-open-button ${copiedStarter ? "is-copied" : ""}`} onClick={copyStarterAndOpenChatGPT}>
                {copiedStarter ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copiedStarter ? "Starter Copied" : "Copy Starter & Open ChatGPT"}
              </button>
              <p className="paste-note">In ChatGPT, tap the message box, choose <strong>Paste</strong>, then press <strong>Send</strong>.</p>
              <button className="secondary-button" onClick={saveCurrentStarter}><Save aria-hidden="true" /> Save this starter</button>
            </div>
            <button className="text-action" onClick={() => setStep(3)}>Go back and change my answers</button>

            <div className="continue-block">
              <h3>You can keep going in your own words. If useful, try one of these:</h3>
              <div className="continue-list">
                {continuationPhrases.map((phrase) => (
                  <button key={phrase} onClick={() => copyContinuation(phrase)}>
                    <span>{phrase}</span>
                    {copiedContinuation === phrase ? <Check aria-label="Copied" /> : <Copy aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="quiet-win-card">
              <img src="./assets/quiet-win-path.jpg" alt="" aria-hidden="true" />
              <div className="quiet-win-copy">
                <div className="quiet-win-title"><Sparkles aria-hidden="true" /> Look for your Quiet Win</div>
                <p className="quiet-win-suggestion">{quietWinSuggestion}</p>
                <p>A Quiet Win doesn’t need to solve everything. It’s simply one small moment where something feels clearer, easier or more doable than it did before.</p>
                <p className="quiet-win-question">What would a Quiet Win look like for you?</p>
              </div>
            </div>

            <section className="home-screen-cta" aria-labelledby="home-screen-return-title">
              <h3 id="home-screen-return-title">Want to come back to this easily?</h3>
              <p>You can add <strong>Find Your Voice With AI</strong> to your phone or computer home screen for quick access anytime.</p>
              <button onClick={() => setHomeGuidanceOpen(true)}>How to add it <ArrowRight aria-hidden="true" /></button>
            </section>

            <div className="community-cta">
              <h3>Want to keep going?</h3>
              <p><strong>AI Confidence for Women 55+</strong> is my free community for women who want simple, practical support using AI.</p>
              <a href="https://hub.aidoable.com/communities/groups/welcome-to-ai-confidence-for-w/about" target="_blank" rel="noreferrer">Join the free community <ExternalLink aria-hidden="true" /></a>
              <p className="community-note">Not a woman 55+? You’re still very welcome to use Find Your Voice With AI and follow AI Doable.</p>
            </div>
            <button className="start-again" onClick={startAgain}>Start again</button>
          </div>
        )}
      </section>

      {historyOpen && (
        <div className="history-overlay" role="presentation" onMouseDown={() => setHistoryOpen(false)}>
          <aside className="history-drawer" role="dialog" aria-modal="true" aria-labelledby="history-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="history-header">
              <div>
                <p className="history-kicker">Saved on this device</p>
                <h2 id="history-title">My previous starters</h2>
              </div>
              <button className="close-history" onClick={() => setHistoryOpen(false)} aria-label="Close previous starters"><X aria-hidden="true" /></button>
            </div>
            <p className="history-intro">Here’s where I started. Here’s what I asked. Here’s what changed.</p>
            <p className="storage-note">Your saved starters stay on this browser and device. They won’t automatically appear on another device, and clearing browser data may remove them.</p>

            {savedStarters.length === 0 ? (
              <div className="history-empty"><p>You haven’t saved a starter yet.</p><span>When you do, it’ll appear here.</span></div>
            ) : (
              <div className="saved-list">
                {savedStarters.map((item) => (
                  <article className="saved-item" key={item.id}>
                    <p className="saved-date">{formatSavedDate(item.savedAt)}</p>
                    <input className="saved-title" value={item.title} onChange={(event) => updateSavedStarterTitle(item.id, event.target.value)} aria-label="Saved starter title" />
                    <div className="saved-context">
                      <p className="saved-direction">{item.direction}</p>
                      {item.quietWin.trim() && <span className="quiet-win-indicator" aria-label="Quiet Win recorded"><Check aria-hidden="true" /> Quiet Win</span>}
                    </div>
                    <p className="saved-preview">{item.starter.split("\n")[0]}</p>
                    <div className="saved-actions">
                      <button onClick={() => openSavedStarter(item)}>Open</button>
                      <button onClick={() => copyText(item.starter)}><Copy aria-hidden="true" /> Copy</button>
                      <button className="delete-action" onClick={() => deleteSavedStarter(item.id)}><Trash2 aria-hidden="true" /> Delete</button>
                    </div>
                    <label className="quiet-note-label" htmlFor={`quiet-win-${item.id}`}>Your Quiet Win <span>(Optional)</span><small>What became clearer, easier or more doable?</small></label>
                    <div className="history-quiet-input">
                      <textarea id={`quiet-win-${item.id}`} value={item.quietWin} onChange={(event) => updateQuietWin(item.id, event.target.value)} rows={2} />
                      {speechAvailable && <button className={`voice-button ${activeQuietWinId === item.id ? "is-listening" : ""}`} onClick={() => startQuietWinDictation(item)} aria-label={activeQuietWinId === item.id ? "Voice input is listening" : "Speak your Quiet Win"} title={activeQuietWinId === item.id ? "Voice input is listening" : "Speak your Quiet Win"}><Mic aria-hidden="true" /></button>}
                    </div>
                    {activeQuietWinId === item.id && <div className="voice-status" role="status"><span className="listening-dot" aria-hidden="true" /> Listening… <button onClick={stopQuietWinDictation}><Square aria-hidden="true" /> Stop</button></div>}
                    {quietWinVoiceMessage?.id === item.id && <p className="voice-message" role="status">{quietWinVoiceMessage.message}</p>}
                    {quietWinSavedId === item.id && <p className="quiet-note-saved" role="status"><Check aria-hidden="true" /> Saved</p>}
                  </article>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {homeGuidanceOpen && (
        <div className="guidance-overlay" role="presentation" onMouseDown={() => setHomeGuidanceOpen(false)}>
          <aside className="guidance-dialog" role="dialog" aria-modal="true" aria-labelledby="home-guidance-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="guidance-header">
              <div>
                <p className="history-kicker">Quick access</p>
                <h2 id="home-guidance-title">How to add it</h2>
              </div>
              <button className="close-history" onClick={() => setHomeGuidanceOpen(false)} aria-label="Close Home Screen guidance"><X aria-hidden="true" /></button>
            </div>
            <div className="guidance-steps">
              <section>
                <h3>iPhone / iPad</h3>
                <p>Open the tool in Safari, tap <strong>Share</strong>, then choose <strong>Add to Home Screen</strong>.</p>
              </section>
              <section>
                <h3>Android</h3>
                <p>Open the tool in Chrome, open the browser menu, then choose <strong>Add to Home screen</strong> or <strong>Install app</strong> if that option appears.</p>
              </section>
              <section>
                <h3>Computer</h3>
                <p>Look in your browser menu for <strong>Install app</strong>, <strong>Create shortcut</strong>, or a similar option.</p>
              </section>
            </div>
            <p className="permission-note"><strong>Note:</strong> The first time you use voice input from the home-screen version, your device may ask for microphone permission. Choose Allow if you’d like to use voice.</p>
          </aside>
        </div>
      )}
    </main>
  );
}
