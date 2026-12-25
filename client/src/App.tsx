import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import "./App.css";

const API = "http://localhost:5000/api";
const SUGGESTIONS = [
  "Something spicy under ₹300",
  "Vegetarian dinner for two",
  "Biryani under ₹400",
];

type Msg = { role: "user" | "assistant"; content: string };
type Screen = "welcome" | "auth" | "chat";
type Mode = "login" | "signup";

const emptyForm = {
  name: "",
  email: "",
  password: "",
  diet: "nonveg",
  allergies: "",
  city: "",
  address: "",
  budget: "500",
};

async function post(path: string, body: unknown, token?: string) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={wide ? "field wide" : "field"}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("welcome");
  const [mode, setMode] = useState<Mode>("login");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [form, setForm] = useState(emptyForm);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  const update =
    (key: keyof typeof emptyForm) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function login(email: string, password: string) {
    const data = await post("/auth/login", { email, password });
    setToken(data.token);
    setMessages([]);
    setError("");
    setScreen("chat");
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(form.email.trim(), form.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function signup(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/auth/signup", {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        diet: form.diet,
        allergies: form.allergies.split(",").map((s) => s.trim()).filter(Boolean),
        city: form.city.trim(),
        address: form.address.trim(),
        budget: Number(form.budget),
      });
      await login(form.email.trim(), form.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function send(text: string, confirmOrder = false) {
    const clean = text.trim();
    if (!clean || busy) return;
    const history = messages.slice(-20);
    setMessages((m) => [...m, { role: "user", content: clean }]);
    setInput("");
    setBusy(true);
    setError("");
    try {
      const data = await post("/genie/chat", { message: clean, history, confirmOrder }, token);
      setMessages((m) => [...m, { role: "assistant", content: data.reply ?? "" }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    setToken("");
    setMessages([]);
    setInput("");
    setError("");
    setScreen("welcome");
  }

  if (screen === "welcome") {
    return (
      <div className="page">
        <div className="hero">
          <div className="logo-badge">🧞</div>
          <h1>Twiggy Genie</h1>
          <p className="tagline">
            Tell me what you're craving. I'll find the right restaurant, check your diet and
            allergies, and get your order ready.
          </p>
          <div className="chips">
            <span>🌶️ Spice level</span>
            <span>🥗 Diet-safe picks</span>
            <span>🛵 Fast delivery</span>
          </div>
          <div className="hero-actions">
            <button className="btn primary big" onClick={() => { setMode("signup"); setError(""); setScreen("auth"); }}>
              Create account
            </button>
            <button className="btn ghost big" onClick={() => { setMode("login"); setError(""); setScreen("auth"); }}>
              I already have an account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === "auth") {
    return (
      <div className="page">
        <div className="auth-card">
          <button className="back" onClick={() => { setError(""); setScreen("welcome"); }}>
            ← Back
          </button>
          <div className="tabs">
            <button className={mode === "login" ? "tab active" : "tab"} onClick={() => { setMode("login"); setError(""); }}>
              Log in
            </button>
            <button className={mode === "signup" ? "tab active" : "tab"} onClick={() => { setMode("signup"); setError(""); }}>
              Sign up
            </button>
          </div>

          {mode === "login" ? (
            <form className="form" onSubmit={handleLogin}>
              <h2>Welcome back</h2>
              <Field label="Email">
                <input type="email" value={form.email} onChange={update("email")} required />
              </Field>
              <Field label="Password">
                <input type="password" value={form.password} onChange={update("password")} required />
              </Field>
              {error && <div className="error">{error}</div>}
              <button className="btn primary full" disabled={busy}>
                {busy ? "Logging in…" : "Log in"}
              </button>
            </form>
          ) : (
            <form className="form" onSubmit={signup}>
              <h2>Create your account</h2>
              <div className="grid">
                <Field label="Full name">
                  <input value={form.name} onChange={update("name")} required />
                </Field>
                <Field label="Email">
                  <input type="email" value={form.email} onChange={update("email")} required />
                </Field>
                <Field label="Password (6+ characters)">
                  <input type="password" minLength={6} value={form.password} onChange={update("password")} required />
                </Field>
                <Field label="Diet">
                  <select value={form.diet} onChange={update("diet")}>
                    <option value="veg">Vegetarian</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-vegetarian</option>
                    <option value="jain">Jain</option>
                  </select>
                </Field>
                <Field label="City">
                  <input value={form.city} onChange={update("city")} required />
                </Field>
                <Field label="Budget per meal (₹)">
                  <input type="number" min={0} value={form.budget} onChange={update("budget")} />
                </Field>
                <Field label="Allergies (comma separated)" wide>
                  <input placeholder="e.g. peanut, gluten" value={form.allergies} onChange={update("allergies")} />
                </Field>
                <Field label="Delivery address" wide>
                  <input value={form.address} onChange={update("address")} required />
                </Field>
              </div>
              {error && <div className="error">{error}</div>}
              <button className="btn primary full" disabled={busy}>
                {busy ? "Creating account…" : "Create account"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page chat-page">
      <header className="topbar">
        <div className="brand">
          <span className="logo-sm">🧞</span> Twiggy Genie
        </div>
        <button className="btn ghost small" onClick={logout}>Log out</button>
      </header>

      <div className="chat" ref={listRef}>
        {messages.length === 0 && (
          <div className="empty">
            <h3>What are you in the mood for?</h3>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="suggestion" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`row-msg ${m.role}`}>
            {m.role === "assistant" && <div className="avatar">🧞</div>}
            <div className={`bubble ${m.role}`}>{m.content}</div>
          </div>
        ))}

        {busy && (
          <div className="row-msg assistant">
            <div className="avatar">🧞</div>
            <div className="bubble assistant typing">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}

        {error && <div className="error">{error}</div>}
      </div>

      <footer className="composer-wrap">
        <button
          className="btn confirm"
          disabled={busy || messages.length === 0}
          onClick={() => send("Yes, please place the order.", true)}
        >
          ✅ Yes, place the order
        </button>
        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask for food, e.g. spicy veg under 300"
            maxLength={500}
          />
          <button className="btn primary" disabled={busy || !input.trim()}>
            Send
          </button>
        </form>
      </footer>
    </div>
  );
}