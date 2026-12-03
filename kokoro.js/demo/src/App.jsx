import { useRef, useState, useEffect } from "react";
import { motion } from "motion/react";

export default function App() {
  const workerRef = useRef(/** @type {Worker | null} */ (null));
  const busyRef = useRef(false);
  const audioUrls = useRef(/** @type {Set<string>} */ (new Set()));

  const [inputText, setInputText] = useState(
    "Life is like a box of chocolates. You never know what you're gonna get.",
  );
  const [selectedSpeaker, setSelectedSpeaker] = useState(
    /** @type {import("./messages.js").VoiceId} */ ("af_heart"),
  );

  const [voices, setVoices] = useState(
    /** @type {import("./messages.js").Voices | null} */ (null),
  );
  const [status, setStatus] = useState(
    /** @type {import("./messages.js").Status} */ ("loading"),
  );
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [loadingMessage, setLoadingMessage] = useState("Loading...");
  const [attempt, setAttempt] = useState(0);

  const [results, setResults] = useState(
    /** @type {import("./messages.js").Result[]} */ ([]),
  );

  // We use the `useEffect` hook to setup the worker as soon as the `App` component is mounted.
  useEffect(() => {
    const worker = new Worker(new URL("./worker.js", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;
    const urls = audioUrls.current;

    /** @param {MessageEvent<import("./messages.js").WorkerResponse>} e */
    const onMessageReceived = (e) => {
      switch (e.data.status) {
        case "device":
          setLoadingMessage(`Loading model (device="${e.data.device}")`);
          break;
        case "ready":
          setStatus("ready");
          setVoices(e.data.voices);
          break;
        case "error":
          busyRef.current = false;
          setError(e.data.error);
          setStatus(e.data.fatal ? "failed" : "ready");
          break;
        case "complete": {
          const { audio, text } = e.data;
          const src = URL.createObjectURL(audio);
          urls.add(src);
          busyRef.current = false;
          setResults((prev) => [{ text, src }, ...prev]);
          setStatus("ready");
          break;
        }
      }
    };

    /** @param {ErrorEvent} e */
    const onErrorReceived = (e) => {
      console.error("Worker error:", e);
      busyRef.current = false;
      setError(e.message || "The speech worker failed.");
      setStatus("failed");
    };

    const onMessageError = () => {
      busyRef.current = false;
      setError("A response from the speech worker could not be decoded.");
      setStatus("failed");
    };

    // Attach the callback function as an event listener.
    worker.addEventListener("message", onMessageReceived);
    worker.addEventListener("error", onErrorReceived);
    worker.addEventListener("messageerror", onMessageError);

    // Define a cleanup function for when the component is unmounted.
    return () => {
      worker.removeEventListener("message", onMessageReceived);
      worker.removeEventListener("error", onErrorReceived);
      worker.removeEventListener("messageerror", onMessageError);
      worker.terminate();
      workerRef.current = null;
      busyRef.current = false;
    };
  }, [attempt]);

  useEffect(() => {
    const urls = audioUrls.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const retryLoading = () => {
    setError(null);
    setLoadingMessage("Loading...");
    setStatus("loading");
    setAttempt((previous) => previous + 1);
  };

  const clearResults = () => {
    for (const url of audioUrls.current) {
      URL.revokeObjectURL(url);
    }
    audioUrls.current.clear();
    setResults([]);
  };

  /** @param {import("react").SubmitEvent<HTMLFormElement>} e */
  const handleSubmit = (e) => {
    e.preventDefault();
    if (status !== "ready" || busyRef.current || !workerRef.current) {
      return;
    }
    const text = inputText.trim();
    if (!text) {
      setError("Enter some text to generate speech.");
      return;
    }
    busyRef.current = true;
    setError(null);
    setStatus("running");

    /** @type {import("./messages.js").GenerateRequest} */
    const request = {
      type: "generate",
      text,
      voice: selectedSpeaker,
    };
    workerRef.current.postMessage(request);
  };

  return (
    <div className="studio-shell">
      <header className="studio-navbar">
        <div className="studio-brand">
          <span>Kokoro TTS</span>
          <span className="studio-badge">0.9.4 · WebGPU / WASM</span>
        </div>
        <nav className="studio-nav-links" aria-label="DarbotLM links">
          <a
            href="https://darbotlm.github.io/Yumlog/"
            target="_blank"
            rel="noreferrer"
          >
            Yumlog Studio
          </a>
          <a
            href="https://github.com/DarbotLM/kokoro"
            target="_blank"
            rel="noreferrer"
          >
            DarbotLM/kokoro
          </a>
          <a
            href="https://github.com/DarbotLM/kokoro-onnx"
            target="_blank"
            rel="noreferrer"
          >
            kokoro-onnx
          </a>
          <a
            href="https://github.com/DarbotLM/gen-audio"
            target="_blank"
            rel="noreferrer"
          >
            gen-audio
          </a>
        </nav>
      </header>

      <main className="studio-main">
        <div className="studio-status-bar" role={error ? "alert" : "status"}>
          <div className="flex items-center gap-3">
            {status === "loading" || status === "running" ? (
              <span className="studio-pulse" aria-hidden="true" />
            ) : null}
            <span
              style={{
                color: error
                  ? "var(--studio-danger)"
                  : status === "ready"
                    ? "var(--studio-accent)"
                    : "var(--studio-text)",
              }}
            >
              {error ??
                (status === "ready"
                  ? `READY · ${voices ? Object.keys(voices).length : 0} voices loaded`
                  : status === "running"
                    ? `SYNTHESIZING · voice=${selectedSpeaker}`
                    : loadingMessage)}
            </span>
          </div>
          {status === "failed" && (
            <button
              type="button"
              onClick={retryLoading}
              className="studio-secondary-btn"
            >
              Retry loading
            </button>
          )}
        </div>

        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="studio-card"
        >
          <div className="studio-card-header">
            <div>
              <p className="studio-eyebrow">DARBOTLM SPEECH WORKBENCH</p>
              <h1 style={{ fontSize: "18px", fontWeight: 650 }}>
                Kokoro-82M Browser Speech Synthesis
              </h1>
            </div>
            <span
              style={{
                fontSize: "12px",
                color: "var(--studio-muted)",
                fontFamily: "var(--studio-font-mono)",
              }}
            >
              React 19.3 · Vite 8.4 · Motion 14
            </span>
          </div>

          <form onSubmit={handleSubmit} className="studio-card-body">
            <label
              htmlFor="kokoro-input"
              className="studio-eyebrow"
              style={{ color: "var(--studio-muted)" }}
            >
              INPUT TEXT
            </label>
            <textarea
              id="kokoro-input"
              aria-label="Text to speak"
              placeholder="Enter text..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="studio-input min-h-[120px] max-h-[320px] resize-y"
              rows={Math.min(8, Math.max(4, inputText.split("\n").length))}
            />
            <div className="studio-controls-row">
              <select
                aria-label="Voice"
                value={selectedSpeaker}
                onChange={(e) => {
                  const voice = e.target.value;
                  if (voices && Object.hasOwn(voices, voice)) {
                    setSelectedSpeaker(
                      /** @type {import("./messages.js").VoiceId} */ (voice),
                    );
                  }
                }}
                className="studio-input"
              >
                {voices ? (
                  Object.entries(voices).map(([id, voice]) => (
                    <option key={id} value={id}>
                      {voice.name} (
                      {voice.language === "en-us" ? "American" : "British"}{" "}
                      {voice.gender})
                    </option>
                  ))
                ) : (
                  <option value={selectedSpeaker}>{selectedSpeaker}</option>
                )}
              </select>
              <button
                type="submit"
                className="studio-primary-btn"
                disabled={status !== "ready" || inputText.trim() === ""}
              >
                {status === "running" ? "Generating..." : "Generate speech"}
              </button>
            </div>
          </form>
        </motion.section>

        {results.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="studio-card"
          >
            <div className="studio-card-header">
              <div>
                <p className="studio-eyebrow">GENERATED CLIPS</p>
                <h2 style={{ fontSize: "16px", fontWeight: 650 }}>
                  Session Audio Output ({results.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={clearResults}
                className="studio-secondary-btn"
              >
                Clear results
              </button>
            </div>
            <div className="studio-card-body">
              {results.map((result, i) => (
                <article key={result.src} className="studio-result-item">
                  <div className="studio-result-meta">
                    <span>CLIP #{results.length - i}</span>
                    <span>24 kHz WAV</span>
                  </div>
                  <p style={{ fontSize: "14px", lineHeight: 1.6 }}>
                    {result.text}
                  </p>
                  <audio controls src={result.src} className="w-full">
                    Your browser does not support the audio element.
                  </audio>
                </article>
              ))}
            </div>
          </motion.section>
        )}
      </main>
    </div>
  );
}
