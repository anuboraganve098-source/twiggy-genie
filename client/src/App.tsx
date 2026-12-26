import TrackMap from "./TrackMap";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import "./App.css";

const API = "http://localhost:5000/api";
// Replace with your own UPI ID (for example, yourname@okaxis). The payment app sends money to this ID.
const UPI_ID = "yourname@upi";
const UPI_NAME = "Twiggy Genie";
const SUGGESTIONS = ["Something spicy under ₹300", "Vegetarian dinner for two", "Any sweet available?"];
const EMOJIS = ["🍛", "🥘", "🍜", "🍲", "🥗", "🍝", "🥟"];
const DIET_LABEL: Record<string, string> = {
  veg: "Vegetarian",
  eggetarian: "Eggetarian",
  nonveg: "Non-vegetarian",
  jain: "Jain",
};
const STEPS = ["Placed", "Preparing", "On the way", "Delivered"];

type AppKey = "gpay" | "phonepe";
const PAY_APPS: Record<AppKey, { name: string; pkg: string; badge: string }> = {
  gpay: { name: "Google Pay", pkg: "com.google.android.apps.nbu.paisa.user", badge: "G Pay" },
  phonepe: { name: "PhonePe", pkg: "com.phonepe.app", badge: "Pe" },
};

type Obj = Record<string, any>;
// Remembers which dishes were shown, keeping the numbers the user sees in the reply.
function dishNote(results: any[], reply: string) {
  const found = new Map<string, { id: string; name: string; place: string; price: number }>();
  const walk = (v: any, place = "") => {
    if (Array.isArray(v)) return v.forEach((x) => walk(x, place));
    if (!v || typeof v !== "object") return;
    const here = v.restaurant?.name ?? (v.topDishes || v.dishes ? v.name : place) ?? place;
    if (v.id && v.name && v.price && !v.topDishes) found.set(v.id, { id: v.id, name: v.name, place: here ?? "", price: v.price });
    else Object.values(v).forEach((x) => walk(x, here));
  };
  results.forEach((r) => walk(r.output));
  const dishes = [...found.values()];
  const describe = (d: (typeof dishes)[number]) => `${d.name}${d.place ? ` at ${d.place}` : ""}, ₹${d.price}, id ${d.id}`;

  const numbered: string[] = [];
  for (const line of reply.split("\n")) {
    const match = line.match(/^\s*(\d+)[.)]\s+(.*)/);
    if (!match) continue;
    const text = match[2].toLowerCase();
    // Best match: the dish name must appear; restaurant and price break ties.
    const score = (d: (typeof dishes)[number]) =>
      d.name.length + (d.place && text.includes(d.place.toLowerCase()) ? 1000 : 0) + (text.includes(`₹${d.price}`) ? 500 : 0);
    const best = dishes.filter((d) => text.includes(d.name.toLowerCase())).sort((x, y) => score(y) - score(x))[0];
    if (best) numbered.push(`number ${match[1]} = ${describe(best)}`);
  }

  const lines = numbered.length ? numbered : dishes.slice(0, 15).map(describe);
  return lines.length ? `\n\n[Dishes found, for reference only: ${lines.join("; ")}]` : "";
}

type Msg = { role: "user" | "assistant"; content: string; tools?: Obj[]; note?: string; track?: Obj };
type Tab = "home" | "chat" | "cart" | "orders" | "profile";
type Screen = "splash" | "welcome" | "auth" | "app";

const emptyForm = {
  name: "",
  email: "",
  password: "",
  diet: "nonveg",
  allergies: "",
  city: "",
  address: "",
  houseNo: "",
  street: "",
  state: "",
  pincode: "",
  budget: "500",
};

const msg = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");
const idOf = (o: Obj) => o._id ?? o.id;
const emojiFor = (s: string) => EMOJIS[s.length % EMOJIS.length];
const CUISINE_IMAGES: [string, string][] = [
  ["biryani", "/images/biryani.jpg"],
  ["dessert", "/images/sweets.jpg"],
  ["sweet", "/images/sweets.jpg"],
  ["south", "/images/south-indian.jpg"],
  ["north", "/images/north-indian.jpg"],
  ["chaat", "/images/chaat.jpg"],
];
const DEFAULT_IMAGE = "/images/default.jpg";

// Uses the restaurant's own image if it has one, otherwise picks a photo by cuisine.
function imageFor(o: Obj): string {
  if (o.image) return o.image;
  const cuisine = String(o.cuisine ?? "").toLowerCase();
  const match = CUISINE_IMAGES.find(([key]) => cuisine.includes(key));
  return match ? match[1] : DEFAULT_IMAGE;
}

// Payment link. On Android it opens the chosen app directly; elsewhere it uses the generic UPI link.
function upiLink(app: AppKey, amount: number) {
  const params =
    `pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(UPI_NAME)}` +
    `&am=${amount}&cu=INR&tn=${encodeURIComponent("Twiggy Genie order")}`;
  if (/Android/i.test(navigator.userAgent)) {
    return `intent://pay?${params}#Intent;scheme=upi;package=${PAY_APPS[app].pkg};end`;
  }
  return `upi://pay?${params}`;
}

// Which tracker step to show. Uses the saved status when the restaurant side sets one;
// otherwise estimates progress from the time since the order was placed and its delivery time.
function stepIndex(o: Obj, now: number): number {
  const known: Record<string, number> = { preparing: 1, out_for_delivery: 2, delivered: 3 };
  if (known[o.status] !== undefined) return known[o.status];
  const elapsedMin = (now - new Date(o.createdAt).getTime()) / 60000;
  const ratio = elapsedMin / Math.max(o.etaMinutes ?? 30, 1);
  if (ratio >= 1) return 3;
  if (ratio >= 0.6) return 2;
  if (ratio >= 0.25) return 1;
  return 0;
}

function minutesLeft(o: Obj, now: number): number {
  const elapsedMin = (now - new Date(o.createdAt).getTime()) / 60000;
  return Math.max(0, Math.round((o.etaMinutes ?? 0) - elapsedMin));
}

async function api(path: string, opts: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API}${path}`, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: {
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data: Obj = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status})`);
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

function Photo({ src, name, className }: { src?: string; name: string; className: string }) {
  if (src) {
    return <img className={className} src={src} alt={name} />;
  }
  return (
    <div className={`${className} photo-fallback`}>
      <span>{emojiFor(name)}</span>
    </div>
  );
}
function Chili() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ display: "inline-block", verticalAlign: "-2px" }}
    >
      <path
        d="M17.5 2c-.8 1.6-2.2 2.9-4 3.6C11.4 6.6 9 9.4 8 13c-1.1 3.9-.7 7 .9 8.5 1.3 1.2 3.7.3 5.3-1.6 2.2-2.7 3.4-6.5 3.6-10.3.1-2 .3-4.1 1.1-5.8.2-.5.1-1-.2-1.4-.5-.6-1.4-.5-1.2-.4z"
        fill="#d7261e"
      />
      <path
        d="M15 3.5c1-.8 2.2-1.2 3.4-1.3.4 0 .6.5.3.8-.8.9-1.4 1.8-2 2.8-.3.4-1 .3-1.1-.2-.1-.7-.2-1.3-.6-2.1z"
        fill="#2e7d32"
      />
    </svg>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("splash");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [token, setToken] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [query, setQuery] = useState("");
  const [restaurants, setRestaurants] = useState<Obj[]>([]);
  const [open, setOpen] = useState<Obj | null>(null);
  const [menu, setMenu] = useState<Obj[]>([]);
  const [cart, setCart] = useState<Obj | null>(null);
  const [preview, setPreview] = useState<Obj | null>(null);
  const [payMode, setPayMode] = useState<"app" | "pending" | null>(null);
  const [paymentApp, setPaymentApp] = useState<AppKey>("gpay");
  const [orderDone, setOrderDone] = useState<Obj | null>(null);
  const [orders, setOrders] = useState<Obj[]>([]);
  const [showHint, setShowHint] = useState(true);
  const [notice, setNotice] = useState("");
  const [profile, setProfile] = useState<Obj | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: "",
    diet: "nonveg",
    allergies: "",
    city: "",
    budget: "",
    address: "",
    houseNo: "",
    street: "",
    state: "",
    pincode: "",
  });
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const chatRef = useRef<HTMLDivElement>(null);

  const cartItems: Obj[] = cart?.items ?? [];
  const cartCount = cartItems.reduce((n, i) => n + (i.quantity ?? 0), 0);
  const cartTotal =
    cart?.total ?? cartItems.reduce((n, i) => n + (i.price ?? 0) * (i.quantity ?? 0), 0);
  const pick = (k: string) => preview?.[k] ?? preview?.summary?.[k];
  const needsReconfirm = Boolean(pick("needsReconfirm"));
  const payTotal = pick("total") ?? cartTotal;

  useEffect(() => {
    const el = chatRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  useEffect(() => {
    if (screen !== "splash") return;
    const timer = setTimeout(() => setScreen("welcome"), 3000);
    return () => clearTimeout(timer);
  }, [screen]);

  useEffect(() => {
    if (!token) return;
    loadRestaurants(token, "");
    loadCart(token);
    loadProfile(token);
  }, [token]);

  useEffect(() => {
    if (token && tab === "profile") loadProfile(token);
  }, [tab, token]);

  // Orders refresh every 30 seconds while the Orders tab is open.
  useEffect(() => {
    if (!token || tab !== "orders") return;
    loadOrders(token);
    const timer = setInterval(() => loadOrders(token), 30000);
    return () => clearInterval(timer);
  }, [tab, token]);

  const update =
    (key: keyof typeof emptyForm) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  function go(t: Tab) {
    setError("");
    setTab(t);
    if (t !== "cart") setPayMode(null);
  }

  function logout() {
    setToken("");
    setCart(null);
    setRestaurants([]);
    setOpen(null);
    setMenu([]);
    setPreview(null);
    setPayMode(null);
    setOrderDone(null);
    setOrders([]);
    setProfile(null);
    setEditingProfile(false);
    setMessages([]);
    setScreen("welcome");
  }

  async function login(email: string, password: string) {
    const data = await api("/auth/login", { body: { email, password } });
    setToken(data.token);
    setTab("home");
    setScreen("app");
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(form.email.trim(), form.password);
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function signup(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/signup", {
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          diet: form.diet,
          allergies: form.allergies.split(",").map((s) => s.trim()).filter(Boolean),
          city: form.city.trim(),
          address: form.address.trim(),
          houseNo: form.houseNo.trim(),
          street: form.street.trim(),
          state: form.state.trim(),
          pincode: form.pincode.trim(),
          budget: Number(form.budget),
        },
      });
      await login(form.email.trim(), form.password);
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function loadRestaurants(t: string, q: string) {
    try {
      const params = new URLSearchParams(q ? { query: q } : {});
      const data = await api(`/restaurants?${params}`, { token: t });
      setRestaurants(data.restaurants ?? []);
    } catch (err) {
      setError(msg(err));
    }
  }

  async function loadCart(t: string) {
    try {
      setCart(await api("/cart", { token: t }));
    } catch (err) {
      setError(msg(err));
    }
  }

  async function loadOrders(t: string) {
    try {
      const data = await api("/orders", { token: t });
      setOrders(data.orders ?? []);
    } catch (err) {
      setError(msg(err));
    }
  }

  async function loadProfile(t: string) {
    try {
      const data = await api("/auth/profile", { token: t });
      const p: Obj = data.user ?? data;
      setProfile(p);
      setProfileForm({
        name: p.name ?? "",
        diet: p.diet ?? "nonveg",
        allergies: (p.allergies ?? []).join(", "),
        city: p.city ?? "",
        budget: String(p.budget ?? ""),
        address: p.address ?? "",
        houseNo: p.houseNo ?? "",
        street: p.street ?? "",
        state: p.state ?? "",
        pincode: p.pincode ?? "",
      });
    } catch (err) {
      setError(msg(err));
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/profile", {
        method: "PUT",
        token,
        body: {
          name: profileForm.name.trim(),
          diet: profileForm.diet,
          allergies: profileForm.allergies.split(",").map((s) => s.trim()).filter(Boolean),
          city: profileForm.city.trim(),
          budget: Number(profileForm.budget),
          address: profileForm.address.trim(),
          houseNo: profileForm.houseNo.trim(),
          street: profileForm.street.trim(),
          state: profileForm.state.trim(),
          pincode: profileForm.pincode.trim(),
        },
      });
      setEditingProfile(false);
      await loadProfile(token);
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function openRestaurant(r: Obj) {
    setError("");
    setBusy(true);
    try {
      const data = await api(`/restaurants/${idOf(r)}/menu`, { token });
      setMenu(data.dishes ?? data.menu ?? []);
      setOpen({ ...r, ...(data.restaurant ?? {}) });
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function addDish(d: Obj) {
    setError("");
    try {
      await api("/cart/items", { body: { dishId: idOf(d), quantity: 1 }, token });
      await loadCart(token);
    } catch (err) {
      setError(msg(err));
    }
  }

  async function removeFromCart(dishId?: string) {
    setError("");
    try {
      await api(dishId ? `/cart/items/${dishId}` : "/cart", { method: "DELETE", token });
      setPreview(null);
      setPayMode(null);
      await loadCart(token);
    } catch (err) {
      setError(msg(err));
    }
  }

  async function cancelMyOrder(orderId: string) {
    setError("");
    try {
      await api(`/orders/${orderId}/cancel`, { method: "POST", token });
      setNotice("Your order has been cancelled.");
    } catch (err) {
      setError(msg(err));
    }
    await loadOrders(token);
  }

  async function loadPreview() {
    setError("");
    setBusy(true);
    try {
      setPreview(await api("/orders/preview", { method: "POST", token }));
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function openReview() {
    setPayMode(null);
    setTab("cart");
    await loadPreview();
  }

  function openApp(app: AppKey) {
    setPaymentApp(app);
    setPayMode("pending");
    window.location.href = upiLink(app, payTotal);
  }

  async function placeOrder() {
    setError("");
    setBusy(true);
    try {
      const eta = pick("etaMinutes");
      await api("/orders/confirm", {
        body: { confirmed: true, reconfirmOverCap: needsReconfirm },
        token,
      });
      setOrderDone({ total: payTotal, eta });
      setPreview(null);
      setOpen(null);
      setPayMode(null);
      setTab("home");
      loadCart(token);
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    const history = messages.slice(-20).map(({ role, content, note }) => ({ role, content: content + (note ?? "") }));
    setMessages((m) => [...m, { role: "user", content: clean }]);
    setInput("");
    setBusy(true);
    setError("");
    try {
      const data = await api("/genie/chat", {
        body: { message: clean, history, confirmOrder: false },
        token,
      });
      const tools = (data.toolCalls ?? []).map((t: Obj, i: number) => ({
        ...t,
        error: data.toolResults?.[i]?.output?.error,
      }));
      const note = dishNote(data.toolResults ?? [], data.reply ?? "");
      const track = (data.toolResults ?? []).find((t: Obj) => t.name === "track_order" && !t.output?.error)?.output;
      setMessages((m) => [...m, { role: "assistant", content: data.reply ?? "", tools, note, track }]);
      const cancelled = (data.toolResults ?? []).some(
        (t: Obj) => t.name === "cancel_order" && !t.output?.error
      );
      if (cancelled) {
        setNotice("Your order has been cancelled.");
        loadOrders(token);
      }
      loadCart(token);
      loadProfile(token);
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }

  async function clearChatRules() {
    try {
      await api("/auth/restrictions", { method: "DELETE", token });
      await loadProfile(token);
    } catch (err) {
      setError(msg(err));
    }
  }

  // ---------- Splash ----------
  if (screen === "splash") {
    return (
      <div className="splash" onClick={() => setScreen("welcome")}>
        <div className="splash-inner">
          <div className="logo-badge small">🧞</div>
          <h1>Twiggy Genie</h1>
          <p>Order from restaurants near you, with your diet and allergies taken care of.</p>
          <div className="perk-list">
            <div className="perk">🥗 Diet-safe menus only</div>
            <div className="perk">🚫 Allergy filters on every search</div>
            <div className="perk">🛵 Fast delivery to your address</div>
          </div>
        </div>
        <span className="splash-hint">Tap anywhere to continue</span>
      </div>
    );
  }

  // ---------- Welcome ----------
  if (screen === "welcome") {
    return (
      <div className="page">
        <div className="welcome-box">
          <span className="eyebrow">Hungry? You're in the right place</span>
          <h2>
            Good food,
            <br />
            made safe for you.
          </h2>
          <p>
            Tell Genie what you're craving. You'll only see dishes that fit your diet,
            allergies and budget.
          </p>

          <div className="feature-grid">
            <div className="feature">
              <span>🔍</span>
              <b>Search any dish</b>
              <small>From open restaurants in your city</small>
            </div>
            <div className="feature">
              <span>🥗</span>
              <b>Diet-safe picks</b>
              <small>Veg, Jain and allergy filters</small>
            </div>
            <div className="feature">
              <span>🛒</span>
              <b>Easy checkout</b>
              <small>Pay online or on delivery</small>
            </div>
          </div>

          <div className="hero-actions">
            <button
              className="btn primary big full"
              onClick={() => { setMode("login"); setError(""); setScreen("auth"); }}
            >
              Log in
            </button>
            <button
              className="btn ghost big full"
              onClick={() => { setMode("signup"); setError(""); setScreen("auth"); }}
            >
              Create a new account
            </button>
          </div>

          <div className="floating" aria-hidden="true">
            <span className="f1">🍛</span>
            <span className="f2">🥟</span>
            <span className="f3">🍮</span>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Login / Sign up ----------
  if (screen === "auth") {
    return (
      <div className="page">
        <div className="auth-card">
          <button className="back" onClick={() => { setError(""); setScreen("welcome"); }}>
            ← Back
          </button>

          {mode === "login" ? (
            <form className="form" onSubmit={handleLogin}>
              <h2>Log in</h2>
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
              <p className="switch">
                New here?{" "}
                <button type="button" className="link-btn" onClick={() => { setMode("signup"); setError(""); }}>
                  Create an account
                </button>
              </p>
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
                <Field label="House / flat number">
                  <input value={form.houseNo} onChange={update("houseNo")} required />
                </Field>
                <Field label="Street / area">
                  <input value={form.street} onChange={update("street")} required />
                </Field>
                <Field label="State">
                  <input value={form.state} onChange={update("state")} required />
                </Field>
                <Field label="Pincode (6 digits)">
                  <input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={form.pincode} onChange={update("pincode")} required />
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
              <p className="switch">
                Already have an account?{" "}
                <button type="button" className="link-btn" onClick={() => { setMode("login"); setError(""); }}>
                  Log in
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ---------- Home ----------
  const homeView = (
    <>
      <div className="hero-strip">
        <h2>What are you craving?</h2>
        <p>Restaurants open in your city, filtered for your diet.</p>
      </div>

      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          loadRestaurants(token, query.trim());
        }}
      >
        <span>🔍</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search dishes, e.g. masala dosa"
        />
      </form>

      <div className="chips">
        <button className="chip" onClick={() => { setQuery("sweet"); loadRestaurants(token, "sweet"); }}>
          🍮 Sweets
        </button>
        <button className="chip" onClick={() => { setQuery(""); loadRestaurants(token, ""); }}>
          All restaurants
        </button>
      </div>

      <h2 className="section">Open near you</h2>
      <div className="grid-cards">
        {restaurants.map((r) => (
          <button key={idOf(r)} className="rest-card" onClick={() => openRestaurant(r)}>
                        <Photo className="rest-img" src={imageFor(r)} name={r.name ?? ""} />
            <div className="rest-body">
              <div className="rest-top">
                <h3>{r.name}</h3>
                {r.rating ? <span className="rating">★ {r.rating}</span> : null}
              </div>
              <p className="meta">{r.cuisine ?? r.city}</p>
              <p className="meta">
                {r.eta ? `${r.eta} min` : ""}
                {r.priceForTwo ? ` · ₹${r.priceForTwo} for two` : ""}
              </p>
            </div>
          </button>
        ))}
      </div>
      {restaurants.length === 0 && <p className="empty-note">No restaurants match. Try another search.</p>}
    </>
  );

  const detailView = open && (
    <div className="detail">
      <button className="back" onClick={() => { setOpen(null); setMenu([]); }}>
        ← Back to restaurants
      </button>
            <Photo className="detail-img" src={imageFor(open)} name={open.name ?? ""} />
      <h2>{open.name}</h2>
      <p className="meta">
        {open.city}
        {open.cuisine ? ` · ${open.cuisine}` : ""}
      </p>

      <div className="rest-info">
        <div className="info-row">
          <span className={open.isOpen ? "open-badge open" : "open-badge closed"}>
            {open.isOpen ? "Open now" : "Closed"}
          </span>
          {(open.opensAt || open.closesAt) && (
            <span className="meta">
              {open.opensAt} – {open.closesAt}
            </span>
          )}
        </div>
        {open.address && <p className="meta">📍 {open.address}</p>}
        {open.phone && (
          <p className="meta">
            📞 <a href={`tel:${open.phone}`}>{open.phone}</a>
          </p>
        )}
        {open.rating ? <p className="meta">★ {open.rating} rating</p> : null}
      </div>

      <h3 className="section">Menu</h3>
      <div className="menu">
        {menu.map((d) => {
          const id = idOf(d);
          const qty = cartItems.find((i) => i.dish === id)?.quantity ?? 0;
          const isVeg = d.vegType === "veg";
          return (
            <div className="dish" key={id}>
              <span className={isVeg ? "veg-mark veg" : "veg-mark nonveg"} />
              <div className="dish-info">
                <h4>{d.name}</h4>
           <p className="meta">
                  ₹{d.price}
                  {d.spiceLevel ? (
                    <>
                      {" · "}
                      <Chili />
                      {` ${d.spiceLevel}`}
                    </>
                  ) : null}
                </p>
   </div>
              {d.image && <img className="dish-img" src={d.image} alt="" />}
              <div className="dish-add">
                {qty > 0 && <span className="qty">{qty}</span>}
                <button className="add-btn" disabled={busy} onClick={() => addDish(d)}>
                  ADD
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  // ---------- Cart & payment ----------
  const cartView = (
    <div className="cart">
      <button className="back" onClick={() => go("home")}>← Back to home</button>
      <h2>Your cart</h2>
      {cartItems.length === 0 ? (
        <p className="empty-note">Your cart is empty. Add dishes from a restaurant.</p>
      ) : (
        <>
          <div className="cart-list">
            {cartItems.map((i) => (
              <div className="cart-row" key={i.dish}>
                <span>
                  {i.quantity} × {i.name}
                </span>
                <span>₹{(i.price ?? 0) * (i.quantity ?? 0)}</span>
                <button type="button" className="link-btn" onClick={() => removeFromCart(i.dish)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="link-btn" onClick={() => removeFromCart()}>
            Clear cart
          </button>
          <div className="bill">
            <span>Item total</span>
            <strong>₹{cartTotal}</strong>
          </div>

          {!preview && (
            <button className="btn primary full" disabled={busy} onClick={loadPreview}>
              Review order
            </button>
          )}

          {/* Step 1: summary and payment method */}
          {preview && payMode === null && (
            <div className="preview">
              <h3>Order summary</h3>
              <p>
                Total: <strong>₹{payTotal}</strong>
              </p>
              {pick("etaMinutes") && <p>Estimated delivery: {pick("etaMinutes")} min</p>}
              {pick("deliveryAddress") && <p>Deliver to: {pick("deliveryAddress")}</p>}
              {needsReconfirm && <p className="warn">This order is over ₹2,000. You'll be asked to confirm.</p>}
              {pick("canPlace") === false && (
                <p className="error">Can't place this order yet. Check that the restaurant is open and your address is set.</p>
              )}

              <h3 className="pay-question">How would you like to pay?</h3>
              <div className="pay-options">
                <button className="pay-card" disabled={busy || pick("canPlace") === false} onClick={() => setPayMode("app")}>
                  <span>📱</span>
                  <b>Pay online</b>
                  <small>Google Pay or PhonePe</small>
                </button>
                <button className="pay-card" disabled={busy || pick("canPlace") === false} onClick={placeOrder}>
                  <span>💵</span>
                  <b>Pay on delivery</b>
                  <small>Cash or UPI at your door</small>
                </button>
              </div>
              <button className="btn ghost full" onClick={() => setPreview(null)}>
                Cancel
              </button>
            </div>
          )}

          {/* Step 2: choose Google Pay or PhonePe */}
          {preview && payMode === "app" && (
            <div className="preview">
              <h3>Choose a payment app</h3>
              <p className="meta">₹{payTotal} will be paid to {UPI_ID}.</p>
              <div className="pay-options">
                {(Object.keys(PAY_APPS) as AppKey[]).map((key) => (
                  <button key={key} className="pay-card" onClick={() => openApp(key)}>
                    <span className={`app-badge ${key}`}>{PAY_APPS[key].badge}</span>
                    <b>{PAY_APPS[key].name}</b>
                    <small>Opens the app with the amount filled in</small>
                  </button>
                ))}
              </div>
              <button className="btn ghost full" onClick={() => setPayMode(null)}>
                Back
              </button>
            </div>
          )}

          {/* Step 3: waiting for payment in the chosen app */}
          {preview && payMode === "pending" && (
            <div className="preview">
              <h3>Pay ₹{payTotal} with {PAY_APPS[paymentApp].name}</h3>
              <p>
                {PAY_APPS[paymentApp].name} should open with the amount filled in. Finish the payment
                there, then come back here.
              </p>
              <div className="upi-box">
                <span>Pay to</span>
                <strong>{UPI_ID}</strong>
                <span>Amount</span>
                <strong>₹{payTotal}</strong>
              </div>
              <p className="meta">
                Nothing opened? Open {PAY_APPS[paymentApp].name} on your phone and pay the amount above to
                the UPI ID.
              </p>
              <button className="btn primary full" onClick={() => openApp(paymentApp)}>
                Open {PAY_APPS[paymentApp].name} again
              </button>
              <button className="btn confirm full" disabled={busy} onClick={placeOrder}>
                I have paid, place order
              </button>
              <button className="btn ghost full" onClick={() => setPayMode(null)}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );

  // ---------- Orders (tracking) ----------
  const now = Date.now();
  const ordersView = (
    <div className="orders">
      <button className="back" onClick={() => go("home")}>← Back to home</button>
      <h2>Your orders</h2>
      {orders.length === 0 && <p className="empty-note">No orders yet. Place one from your cart.</p>}

      {orders.map((o) => {
        if (o.status === "cancelled") {
          return (
            <div className="order-card" key={o.id}>
              <div className="order-top">
                <h3>{o.restaurantName}</h3>
                <strong>₹{o.total}</strong>
              </div>
              <p className="meta">{(o.items ?? []).map((i: Obj) => `${i.quantity} × ${i.name}`).join(", ")}</p>
              <p className="error">Cancelled</p>
            </div>
          );
        }
        const step = stepIndex(o, now);
        const left = minutesLeft(o, now);
        return (
          <div className="order-card" key={o.id}>
            <div className="order-top">
              <div>
                <h3>{o.restaurantName}</h3>
                <p className="meta">{new Date(o.createdAt).toLocaleString("en-IN")}</p>
              </div>
              <strong>₹{o.total}</strong>
            </div>
            <p className="meta">{(o.items ?? []).map((i: Obj) => `${i.quantity} × ${i.name}`).join(", ")}</p>

            {step < 3 && o.from && o.to && (
              <TrackMap from={o.from} to={o.to} createdAt={o.createdAt} etaMinutes={o.etaMinutes} />
            )}

            <div className="tracker">
              {STEPS.map((label, i) => (
                <div key={label} className={i <= step ? "t-step done" : "t-step"}>
                  <span className="t-dot">{i < step ? "✓" : i + 1}</span>
                  <small>{label}</small>
                </div>
              ))}
            </div>

            <p className="track-note">
              {step === 3
                ? "Delivered. Enjoy your meal! 🎉"
                : left > 0
                ? `${STEPS[step]} · about ${left} min left`
                : `${STEPS[step]} · arriving soon`}
            </p>

            {step === 0 && (
              <button type="button" className="btn ghost full" onClick={() => cancelMyOrder(o.id)}>
                Cancel order
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  // ---------- Profile ----------
  const profileView = (
    <div className="profile">
      <button className="back" onClick={() => go("home")}>← Back to home</button>
      <div className="profile-head">
        <div className="avatar-big">{(profile?.name ?? "?").charAt(0).toUpperCase()}</div>
        <div>
          <h2>{profile?.name ?? "Your profile"}</h2>
          <p className="meta">{profile?.email}</p>
        </div>
      </div>

      {profile && !editingProfile && (
        <div className="profile-card">
          <div className="info-grid">
            <div className="info"><span>Diet</span><strong>{DIET_LABEL[profile.diet] ?? profile.diet}</strong></div>
            <div className="info"><span>City</span><strong>{profile.city}</strong></div>
            <div className="info"><span>Budget per meal</span><strong>₹{profile.budget}</strong></div>
            <div className="info"><span>Allergies</span><strong>{(profile.allergies ?? []).join(", ") || "None"}</strong></div>
            <div className="info wide"><span>Delivery address</span><strong>{profile.address}</strong></div>
            <div className="info"><span>House / flat</span><strong>{profile.houseNo || "—"}</strong></div>
            <div className="info"><span>Street / area</span><strong>{profile.street || "—"}</strong></div>
            <div className="info"><span>State</span><strong>{profile.state || "—"}</strong></div>
            <div className="info"><span>Pincode</span><strong>{profile.pincode || "—"}</strong></div>
          </div>
          <button className="btn primary full" onClick={() => setEditingProfile(true)}>
            Edit profile
          </button>
        </div>
      )}

      {profile && editingProfile && (
        <form className="profile-card form" onSubmit={saveProfile}>
          <div className="grid">
            <Field label="Full name">
              <input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} required />
            </Field>
            <Field label="Diet">
              <select value={profileForm.diet} onChange={(e) => setProfileForm({ ...profileForm, diet: e.target.value })}>
                <option value="veg">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-vegetarian</option>
                <option value="jain">Jain</option>
              </select>
            </Field>
            <Field label="City">
              <input value={profileForm.city} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} required />
            </Field>
            <Field label="Budget per meal (₹)">
              <input type="number" min={0} value={profileForm.budget} onChange={(e) => setProfileForm({ ...profileForm, budget: e.target.value })} />
            </Field>
            <Field label="Allergies (comma separated)" wide>
              <input value={profileForm.allergies} onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })} />
            </Field>
            <Field label="Delivery address" wide>
              <input value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} required />
            </Field>
            <Field label="House / flat number">
              <input value={profileForm.houseNo} onChange={(e) => setProfileForm({ ...profileForm, houseNo: e.target.value })} required />
            </Field>
            <Field label="Street / area">
              <input value={profileForm.street} onChange={(e) => setProfileForm({ ...profileForm, street: e.target.value })} required />
            </Field>
            <Field label="State">
              <input value={profileForm.state} onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })} required />
            </Field>
            <Field label="Pincode (6 digits)">
              <input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={profileForm.pincode} onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value })} required />
            </Field>
          </div>
          {error && <div className="error">{error}</div>}
          <button className="btn primary full" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
          <button type="button" className="btn ghost full" onClick={() => setEditingProfile(false)}>
            Cancel
          </button>
        </form>
      )}
    </div>
  );

  // ---------- Genie chat ----------
  const chatView = (
    <div className="chat-page">
      <button className="back" onClick={() => go("home")}>← Back to home</button>
      <div className="chat-layout">
      <div className="chat-box">
        <div className="messages" ref={chatRef}>
          {messages.length === 0 && (
            <div className="empty">
              <div className="genie-big">🧞</div>
              <h3>Hi, I'm Genie. What are you in the mood for?</h3>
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
              <div className={`bubble ${m.role}`}>
                {m.content}
                {m.track && m.track.status !== "cancelled" && (
                  <div className="chat-track">
                    {STEPS.map((label, n) => {
                      const current = ["placed", "preparing", "out_for_delivery", "delivered"].indexOf(m.track!.status);
                      return (
                        <div key={label} className={n <= current ? "done" : ""}>
                          {n <= current ? "●" : "○"} {label}
                        </div>
                      );
                    })}
                    <small>Estimated: {m.track.minutesLeft} min left</small>
                    <button type="button" className="link-btn" onClick={() => go("orders")}>View in Orders</button>
                  </div>
                )}
                {m.tools && m.tools.length > 0 && (
                  <details className="tool-log">
                    <summary>Tool calls ({m.tools.length})</summary>
                    {m.tools.map((t, n) => (
                      <div key={n}>
                        <code>{t.name}({JSON.stringify(t.input ?? {})})</code> {t.error ? `❌ ${t.error}` : "✅"}
                      </div>
                    ))}
                  </details>
                )}
              </div>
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
        </div>

        <div className="chat-actions">
          {(profile?.sessionDiet || profile?.sessionAllergies?.length > 0) && (
            <p className="meta">
              From chat: {[profile?.sessionDiet, ...(profile?.sessionAllergies ?? []).map((a: string) => `no ${a}`)].filter(Boolean).join(", ")}{" "}
              <button type="button" className="link-btn" onClick={clearChatRules}>Clear</button>
            </p>
          )}
          <button className="btn confirm full" disabled={busy || cartCount === 0} onClick={openReview}>
            🧾 Place order{cartCount > 0 ? ` · ₹${cartTotal}` : ""}
          </button>
        </div>

        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie, e.g. spicy veg under 300"
            maxLength={500}
          />
          <button className="btn primary" disabled={busy || !input.trim()}>
            Send
          </button>
        </form>
      </div>

      <aside className="live-cart">
        <h3>🛒 Live cart</h3>
        {cartItems.length === 0 && <p className="meta">Your cart is empty.</p>}
        {cartItems.map((i) => (
          <div className="cart-row" key={i.dish}>
            <span>{i.quantity} × {i.name}</span>
            <span>₹{(i.price ?? 0) * (i.quantity ?? 0)}</span>
            <button type="button" className="link-btn" onClick={() => removeFromCart(i.dish)}>Remove</button>
          </div>
        ))}
        {cartItems.length > 0 && (
          <div className="bill">
            <span>Item total</span>
            <strong>₹{cartTotal}</strong>
          </div>
        )}
      </aside>
      </div>
    </div>
  );

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand brand-btn" onClick={() => { setOpen(null); go("home"); }}>
          <span className="logo-sm">🧞</span> Twiggy Genie
        </button>
        <button className="link-btn" onClick={logout}>
          Log out
        </button>
      </header>

      <main className="content">
        {error && <div className="error">{error}</div>}
        {notice && (
          <div className="notice" role="status" onClick={() => setNotice("")}>
            ✅ {notice} (tap to close)
          </div>
        )}
        {tab === "home" && (open ? detailView : homeView)}
        {tab === "chat" && chatView}
        {tab === "cart" && cartView}
        {tab === "orders" && ordersView}
        {tab === "profile" && profileView}
      </main>
    {["home", "cart", "orders"].includes(tab) && !open && (
  <>
    {showHint && tab === "home" && (
      <div className="genie-hint">
        <button type="button" className="genie-hint-text" onClick={() => { setShowHint(false); go("chat"); }}>
          👋 Hi, I'm Genie! Tell me what you're craving.
        </button>
        <button type="button" className="genie-hint-close" onClick={() => setShowHint(false)} aria-label="Close">
          ×
        </button>
      </div>
    )}
    <button className="genie-coin" onClick={() => { setShowHint(false); go("chat"); }} aria-label="Open Genie">
      <span>🧞</span>
    </button>
  </>
)}
           {cartCount > 0 && tab !== "cart" && tab !== "chat" && (
        <button className="cart-bar" onClick={() => go("cart")}>
          <span>
            {cartCount} item{cartCount > 1 ? "s" : ""} · ₹{cartTotal}
          </span>
          <span>View cart →</span>
        </button>
      )}

      {orderDone && (
        <div className="overlay">
          <div className="order-done">
            <div className="done-emoji">🎉</div>
            <h1>Order placed!</h1>
            <p>We've received your order and it's being prepared.</p>
            <div className="done-stats">
              <div>
                <span>Total</span>
                <strong>₹{orderDone.total}</strong>
              </div>
              <div>
                <span>Arriving in</span>
                <strong>{orderDone.eta ? `${orderDone.eta} min` : "soon"}</strong>
              </div>
            </div>
            <button
              className="btn primary big full"
              onClick={() => { setOrderDone(null); go("orders"); }}
            >
              Track order
            </button>
            <button className="btn ghost big full" onClick={() => setOrderDone(null)}>
              Back to home
            </button>
          </div>
        </div>
      )}

      <nav className="tabbar">
        <button className={tab === "home" ? "tab-btn active" : "tab-btn"} onClick={() => { setOpen(null); go("home"); }}>
          <span>🏠</span>Home
        </button>
        <button className={tab === "cart" ? "tab-btn active" : "tab-btn"} onClick={() => go("cart")}>
          <span>🛒</span>Cart{cartCount ? ` (${cartCount})` : ""}
        </button>
        <button className={tab === "orders" ? "tab-btn active" : "tab-btn"} onClick={() => go("orders")}>
          <span>📦</span>Orders
        </button>
        <button className={tab === "profile" ? "tab-btn active" : "tab-btn"} onClick={() => go("profile")}>
          <span>👤</span>Profile
        </button>
      </nav>
    </div>
  );
}