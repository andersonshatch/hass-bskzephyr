/*
 * BSK Zephyr card for Home Assistant.
 *
 * A speed slider (Off / Night / Low / Medium / High) and a mode selector
 * (Cycle / Extract / Supply) for one BSK Zephyr unit.
 *
 *   type: custom:bskzephyr-card
 *   device: <device id>            # or give any of the entities below
 *   power: switch.kitchen_power    # optional, found from the device
 *   speed: select.kitchen_fan_speed
 *   mode: select.kitchen_fan_mode
 *   name: Kitchen                  # optional, defaults to the device name
 *   color: "#43a047"               # optional accent colour
 *
 * Optional extras, shown only when set (never looked up, never warned about):
 *   temperature: sensor.kitchen_temperature
 *   humidity: sensor.kitchen_humidity
 *   humidity_boost: number.kitchen_humidity_boost
 *   filter: sensor.kitchen_filter_status
 *   capsule: sensor.kitchen_capsule_status
 */

const DOMAIN = "bsk_zephyr";

const SPEEDS = [
  { key: "off", label: "Off", icon: "mdi:fan-off" },
  { key: "night", label: "Night", icon: "mdi:weather-night" },
  { key: "low", label: "Low", icon: "mdi:fan-speed-1" },
  { key: "medium", label: "Medium", icon: "mdi:fan-speed-2" },
  { key: "high", label: "High", icon: "mdi:fan-speed-3" },
];

const MODES = [
  { key: "cycle", label: "Cycle", icon: "mdi:autorenew" },
  { key: "extract", label: "Extract", icon: "mdi:home-export-outline" },
  { key: "supply", label: "Supply", icon: "mdi:home-import-outline" },
];

// Seconds per fan icon rotation, by speed index.
const SPIN = [0, 6, 3, 1.6, 0.8];

// How long an optimistic value is shown while waiting for the device.
const PENDING_MS = 15000;

const STYLE = `
  :host { --zc-accent: #43a047; }
  ha-card {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    color: var(--primary-text-color);
  }
  button {
    font: inherit;
    color: inherit;
    background: none;
    border: none;
    padding: 0;
    margin: 0;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  button:focus-visible, input:focus-visible + .thumb {
    outline: 2px solid var(--primary-text-color);
    outline-offset: 2px;
  }
  button:disabled { cursor: default; }
  .head { display: flex; align-items: center; gap: 12px; }
  .round {
    width: 44px;
    height: 44px;
    flex: none;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.15));
    color: var(--secondary-text-color);
  }
  .on .round { color: var(--zc-accent); }
  .on .badge { background: color-mix(in srgb, var(--zc-accent) 20%, transparent); }
  .badge ha-icon { --mdc-icon-size: 26px; display: flex; }
  .on .badge ha-icon { animation: zc-spin var(--zc-spin, 3s) linear infinite; }
  @keyframes zc-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .on .badge ha-icon { animation: none; }
  }
  .titles { flex: 1; min-width: 0; }
  .name, .status { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name { font-size: 16px; font-weight: 500; }
  .status { font-size: 14px; color: var(--secondary-text-color); }

  .slider { padding: 0 14px; }
  .track { position: relative; height: 20px; }
  .rail, .fill {
    position: absolute;
    top: 7px;
    height: 6px;
    border-radius: 3px;
  }
  .rail { left: 0; right: 0; background: var(--divider-color, rgba(127, 127, 127, 0.3)); }
  .fill { left: 0; width: 0; background: var(--zc-accent); }
  .dot {
    position: absolute;
    top: 6px;
    width: 8px;
    height: 8px;
    margin-left: -4px;
    border-radius: 50%;
    background: var(--disabled-text-color, rgba(127, 127, 127, 0.6));
  }
  .dot.lit { background: var(--zc-accent); }
  .thumb {
    position: absolute;
    top: -4px;
    width: 28px;
    height: 28px;
    margin-left: -14px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    pointer-events: none;
  }
  .fill, .thumb { transition: width 0.15s ease, left 0.15s ease; }
  .dragging .fill, .dragging .thumb { transition: none; }
  /* Invisible native range on top of the drawn track: drag, keys, a11y.
     It overhangs the track by half a thumb each side so its thumb
     centres line up with the dots. */
  input.speed {
    position: absolute;
    left: -14px;
    width: calc(100% + 28px);
    top: -14px;
    height: 48px;
    margin: 0;
    opacity: 0;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }
  input.speed::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 28px;
    height: 28px;
  }
  input.speed::-moz-range-thumb { width: 28px; height: 28px; border: 0; }
  input.speed:disabled { cursor: default; }

  .stops { position: relative; height: 52px; margin: 0 14px; }
  .stop {
    position: absolute;
    top: 0;
    width: 25%;
    height: 100%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 13px;
    color: var(--secondary-text-color);
  }
  .stop ha-icon { --mdc-icon-size: 20px; display: flex; }
  .stop.active { color: var(--primary-text-color); }
  .on .stop.active { color: var(--zc-accent); }

  .modes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    padding: 4px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
  }
  .off .modes { opacity: 0.45; }
  .mode {
    min-height: 64px;
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: 13px;
    color: var(--secondary-text-color);
  }
  .mode ha-icon { --mdc-icon-size: 24px; display: flex; }
  .mode.active {
    background: color-mix(in srgb, var(--primary-text-color) 9%, transparent);
    color: var(--primary-text-color);
  }
  .on .mode.active { color: var(--zc-accent); }

  [hidden] { display: none !important; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 12px;
    border-radius: 18px;
    font-size: 14px;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  .chip ha-icon { --mdc-icon-size: 18px; display: flex; color: var(--secondary-text-color); }
  .chip.boost { margin-left: auto; padding-right: 8px; }
  .chip.boost.active, .chip.boost.active ha-icon { color: var(--zc-accent); }
  .chip.boost.open { background: color-mix(in srgb, var(--primary-text-color) 11%, transparent); }
  .chip .chevron { transition: transform 0.15s ease; }
  .chip.open .chevron { transform: rotate(180deg); }
  .boost-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
  }
  .boost-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 14px; }
  .boost-head label { font-weight: 500; }
  .boost-value { color: var(--secondary-text-color); }
  .boost-value.active { color: var(--zc-accent); }
  .boost-panel input { width: 100%; margin: 0; cursor: pointer; accent-color: var(--zc-accent); }
  .boost-help { font-size: 12px; color: var(--secondary-text-color); }
  .footer { display: flex; flex-wrap: wrap; gap: 20px; font-size: 13px; color: var(--secondary-text-color); }
  .footer > div { display: flex; align-items: center; gap: 6px; }
  .footer ha-icon { --mdc-icon-size: 16px; display: flex; }

  .unavailable .slider, .unavailable .stops, .unavailable .modes { opacity: 0.4; }
  .warning {
    padding: 8px 12px;
    border-radius: 8px;
    font-size: 14px;
    color: var(--primary-text-color);
    background: color-mix(in srgb, var(--warning-color, #ff9800) 25%, transparent);
  }
`;

class BSKZephyrCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = undefined;
    this._hass = undefined;
    this._built = false;
    this._dragIdx = null;
    this._pending = {};
  }

  setConfig(config) {
    if (!config || !(config.device || config.power || config.speed || config.mode)) {
      throw new Error("Set 'device', or the 'power', 'speed' and 'mode' entities");
    }
    this._config = { ...config };
    this._pending = {};
    if (this._built) this._update();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) this._build();
    this._update();
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 4;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  static getStubConfig(hass) {
    const all = Object.values(hass.entities || {});
    const entry = all.find(
      (e) => e.platform === DOMAIN && e.entity_id.startsWith("switch.") && e.device_id
    );
    if (!entry) return { device: "" };

    // A new card starts with every optional extra of the device filled in;
    // removing one from the config hides it.
    const config = { device: entry.device_id };
    for (const e of all) {
      if (e.device_id !== entry.device_id) continue;
      const id = e.entity_id;
      const st = hass.states[id];
      if (!st) continue;
      const cls = st.attributes.device_class;
      const icon = st.attributes.icon || "";
      if (id.startsWith("number.")) config.humidity_boost = id;
      else if (!id.startsWith("sensor.")) continue;
      else if (cls === "temperature") config.temperature = id;
      else if (cls === "humidity") config.humidity = id;
      else if (icon === "mdi:air-filter" || /filter/.test(id)) config.filter = id;
      else if (icon === "mdi:cylinder" || /capsule|hygiene/.test(id)) config.capsule = id;
    }
    return config;
  }

  static getConfigForm() {
    const entity = (domain) => ({ entity: { filter: { domain, integration: DOMAIN } } });
    return {
      schema: [
        { name: "device", selector: { device: { filter: { integration: DOMAIN } } } },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "name", selector: { text: {} } },
            { name: "color", selector: { text: {} } },
          ],
        },
        {
          type: "expandable",
          name: "",
          flatten: true,
          title: "Entities (found from the device if left empty)",
          schema: [
            { name: "power", selector: entity("switch") },
            { name: "speed", selector: entity("select") },
            { name: "mode", selector: entity("select") },
          ],
        },
        {
          type: "expandable",
          name: "",
          flatten: true,
          title: "Extras (shown only when set)",
          schema: [
            { name: "temperature", selector: entity("sensor") },
            { name: "humidity", selector: entity("sensor") },
            { name: "humidity_boost", selector: entity("number") },
            { name: "filter", selector: entity("sensor") },
            { name: "capsule", selector: entity("sensor") },
          ],
        },
      ],
      computeLabel: (s) =>
        ({
          device: "Device",
          name: "Name",
          color: "Accent colour",
          power: "Power switch",
          speed: "Fan speed",
          mode: "Fan mode",
          temperature: "Temperature",
          humidity: "Humidity",
          humidity_boost: "Humidity boost",
          filter: "Filter status",
          capsule: "Capsule status",
        })[s.name],
      computeHelper: (s) =>
        s.name === "color" ? "Any CSS colour, e.g. #43a047 or var(--accent-color)" : undefined,
    };
  }

  // ---------- entities ----------

  _entities() {
    const hass = this._hass;
    const c = this._config;
    let { power, speed, mode } = c;
    if (power && speed && mode) return { power, speed, mode };

    const reg = hass.entities || {};
    const seed = power || speed || mode;
    const deviceId = c.device || (seed && reg[seed] && reg[seed].device_id);
    if (!deviceId) return { power, speed, mode };

    for (const e of Object.values(reg)) {
      if (e.device_id !== deviceId || e.hidden) continue;
      const id = e.entity_id;
      const options = (hass.states[id] && hass.states[id].attributes.options) || [];
      if (!power && id.startsWith("switch.")) power = id;
      else if (!speed && id.startsWith("select.") && options.includes("night")) speed = id;
      else if (!mode && id.startsWith("select.") && options.includes("cycle")) mode = id;
    }
    return { power, speed, mode };
  }

  _name(ents) {
    if (this._config.name) return this._config.name;
    const hass = this._hass;
    const reg = (hass.entities || {})[ents.power];
    const deviceId = this._config.device || (reg && reg.device_id);
    const device = deviceId && hass.devices && hass.devices[deviceId];
    if (device) return device.name_by_user || device.name || "";
    const st = hass.states[ents.power];
    const friendly = (st && st.attributes.friendly_name) || "";
    return friendly.replace(/\s*power$/i, "") || "BSK Zephyr";
  }

  // ---------- DOM ----------

  _build() {
    const root = this.shadowRoot;
    const dots = SPEEDS.map(
      (_, i) => `<div class="dot" style="left:${i * 25}%"></div>`
    ).join("");
    const stops = SPEEDS.map(
      (s, i) => `
        <button type="button" class="stop" data-idx="${i}" style="left:${i * 25}%">
          <ha-icon icon="${s.icon}"></ha-icon><span>${s.label}</span>
        </button>`
    ).join("");
    const modes = MODES.map(
      (m) => `
        <button type="button" class="mode" data-mode="${m.key}">
          <ha-icon icon="${m.icon}"></ha-icon><span>${m.label}</span>
        </button>`
    ).join("");

    root.innerHTML = `
      <style>${STYLE}</style>
      <ha-card>
        <div class="warning" hidden></div>
        <div class="head">
          <button type="button" class="round badge" aria-label="More info">
            <ha-icon icon="mdi:fan"></ha-icon>
          </button>
          <div class="titles">
            <div class="name"></div>
            <div class="status"></div>
          </div>
          <button type="button" class="round power">
            <ha-icon icon="mdi:power"></ha-icon>
          </button>
        </div>
        <div class="chips" hidden>
          <div class="chip temperature" hidden>
            <ha-icon icon="mdi:thermometer"></ha-icon><span></span>
          </div>
          <div class="chip humidity" hidden>
            <ha-icon icon="mdi:water-percent"></ha-icon><span></span>
          </div>
          <button type="button" class="chip boost" aria-expanded="false" hidden>
            <ha-icon icon="mdi:water-plus-outline"></ha-icon><span></span>
            <ha-icon class="chevron" icon="mdi:chevron-down"></ha-icon>
          </button>
        </div>
        <div class="boost-panel" hidden>
          <div class="boost-head">
            <label for="boost">Humidity boost</label>
            <span class="boost-value"></span>
          </div>
          <input id="boost" type="range">
          <div class="boost-help">Runs faster when humidity goes above this level. 100% turns boost off.</div>
        </div>
        <div class="slider">
          <div class="track">
            <div class="rail"></div>
            <div class="fill"></div>
            ${dots}
            <input class="speed" type="range" min="0" max="4" step="1" aria-label="Fan speed">
            <div class="thumb"></div>
          </div>
        </div>
        <div class="stops">${stops}</div>
        <div class="modes" role="group" aria-label="Fan mode">${modes}</div>
        <div class="footer" hidden>
          <div class="filter" hidden>
            <ha-icon icon="mdi:air-filter"></ha-icon><span></span>
          </div>
          <div class="capsule" hidden>
            <ha-icon icon="mdi:cylinder"></ha-icon><span></span>
          </div>
        </div>
      </ha-card>
    `;

    const $ = (sel) => root.querySelector(sel);
    this._el = {
      card: $("ha-card"),
      warning: $(".warning"),
      name: $(".name"),
      status: $(".status"),
      badge: $(".badge"),
      power: $(".power"),
      track: $(".track"),
      fill: $(".fill"),
      thumb: $(".thumb"),
      range: $("input.speed"),
      dots: [...root.querySelectorAll(".dot")],
      stops: [...root.querySelectorAll(".stop")],
      modes: [...root.querySelectorAll(".mode")],
      chips: $(".chips"),
      temperature: $(".chip.temperature"),
      humidity: $(".chip.humidity"),
      boostChip: $(".chip.boost"),
      boostPanel: $(".boost-panel"),
      boostValue: $(".boost-value"),
      boostRange: $("#boost"),
      footer: $(".footer"),
      filter: $(".footer .filter"),
      capsule: $(".footer .capsule"),
    };
    this._boostOpen = false;
    this._boostDrag = null;

    this._el.boostChip.addEventListener("click", () => {
      this._boostOpen = !this._boostOpen;
      this._update();
    });
    const boostRange = this._el.boostRange;
    boostRange.addEventListener("input", () => {
      this._boostDrag = Number(boostRange.value);
      this._update();
    });
    boostRange.addEventListener("change", () => {
      const value = Number(boostRange.value);
      this._boostDrag = null;
      this._setBoost(value);
    });

    const range = this._el.range;
    range.addEventListener("input", () => {
      this._dragIdx = Number(range.value);
      this._el.track.classList.add("dragging");
      this._update();
    });
    range.addEventListener("change", () => {
      const idx = Number(range.value);
      this._dragIdx = null;
      this._el.track.classList.remove("dragging");
      this._setSpeed(idx);
    });
    this._el.stops.forEach((b) =>
      b.addEventListener("click", () => this._setSpeed(Number(b.dataset.idx)))
    );
    this._el.modes.forEach((b) =>
      b.addEventListener("click", () => this._setMode(b.dataset.mode))
    );
    this._el.power.addEventListener("click", () => this._togglePower());
    this._el.badge.addEventListener("click", () => {
      const { power } = this._entities();
      if (power) this._fire("hass-more-info", { entityId: power });
    });

    this._built = true;
  }

  // ---------- state ----------

  _actual(ents) {
    const st = (id) => (id && this._hass.states[id]) || undefined;
    const p = st(ents.power);
    const s = st(ents.speed);
    const m = st(ents.mode);
    const on = !!p && p.state === "on";
    const speedIdx = s ? SPEEDS.findIndex((x) => x.key === s.state) : -1;
    return {
      available: !!p && p.state !== "unavailable",
      on,
      speedIdx, // the speed the unit runs at when on (kept while off)
      idx: on ? Math.max(speedIdx, 0) : 0,
      mode: m ? m.state : undefined,
    };
  }

  _view(ents) {
    const actual = this._actual(ents);
    const p = this._pending;
    const now = Date.now();
    // Drop optimistic values once the device agrees, or after a timeout.
    if (p.idx !== undefined && (p.idx === actual.idx || now > p.until)) delete p.idx;
    if (p.mode !== undefined && (p.mode === actual.mode || now > p.until)) delete p.mode;

    let idx = p.idx !== undefined ? p.idx : actual.idx;
    if (this._dragIdx !== null) idx = this._dragIdx;
    const mode = p.mode !== undefined ? p.mode : actual.mode;
    return { ...actual, idx, mode, on: idx > 0 };
  }

  _update() {
    if (!this._built || !this._hass || !this._config) return;
    const el = this._el;
    const ents = this._entities();
    const missing = ["power", "speed", "mode"].filter(
      (k) => !ents[k] || !this._hass.states[ents[k]]
    );

    el.warning.hidden = missing.length === 0;
    el.warning.textContent = missing.length
      ? `Entity not found: ${missing.map((k) => ents[k] || k).join(", ")}`
      : "";

    const v = this._view(ents);
    const disabled = !v.available;

    el.card.style.setProperty("--zc-accent", this._config.color || "#43a047");
    el.card.style.setProperty("--zc-spin", `${SPIN[v.idx] || 3}s`);
    el.card.classList.toggle("on", v.on);
    el.card.classList.toggle("off", !v.on);
    el.card.classList.toggle("unavailable", disabled);

    el.name.textContent = this._name(ents);
    const modeLabel = (MODES.find((m) => m.key === v.mode) || {}).label;
    el.status.textContent = disabled
      ? "Unavailable"
      : v.on
        ? [SPEEDS[v.idx].label, modeLabel].filter(Boolean).join(" · ")
        : "Off";

    const pct = `${v.idx * 25}%`;
    el.fill.style.width = pct;
    el.thumb.style.left = pct;
    el.dots.forEach((d, i) => d.classList.toggle("lit", v.on && i <= v.idx));
    if (this._dragIdx === null) el.range.value = String(v.idx);
    el.range.setAttribute("aria-valuetext", SPEEDS[v.idx].label);
    el.range.disabled = disabled;

    el.stops.forEach((b, i) => {
      b.classList.toggle("active", i === v.idx);
      b.setAttribute("aria-pressed", String(i === v.idx));
      b.disabled = disabled;
    });
    el.modes.forEach((b) => {
      const active = b.dataset.mode === v.mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
      b.disabled = disabled || !ents.mode;
    });

    el.power.setAttribute("aria-label", v.on ? "Turn off" : "Turn on");
    el.power.disabled = disabled;

    this._updateExtras();
  }

  // Optional extras: shown only when set in the config and present in HA.
  // Nothing is looked up and nothing is warned about.
  _extra(key) {
    const id = this._config[key];
    const st = id && this._hass.states[id];
    return st && st.state !== "unavailable" && st.state !== "unknown" ? st : undefined;
  }

  _format(st) {
    if (this._hass.formatEntityState) return this._hass.formatEntityState(st);
    const unit = st.attributes.unit_of_measurement;
    return unit ? `${st.state} ${unit}` : st.state;
  }

  _updateExtras() {
    const el = this._el;
    const show = (node, st, text) => {
      node.hidden = !st;
      if (st) node.querySelector("span").textContent = text(st);
    };

    const temp = this._extra("temperature");
    const hum = this._extra("humidity");
    show(el.temperature, temp, (s) => this._format(s));
    show(el.humidity, hum, (s) => this._format(s));

    const boost = this._extra("humidity_boost");
    el.boostChip.hidden = !boost;
    if (boost) {
      const a = boost.attributes;
      const min = a.min !== undefined ? a.min : 0;
      const max = a.max !== undefined ? a.max : 100;
      const p = this._pending;
      if (p.boost !== undefined && (p.boost === Number(boost.state) || Date.now() > p.until)) {
        delete p.boost;
      }
      let value = p.boost !== undefined ? p.boost : Number(boost.state);
      if (this._boostDrag !== null) value = this._boostDrag;
      const off = value >= max;

      el.boostChip.querySelector("span").textContent = off ? "Boost off" : `Boost ${value}%`;
      el.boostChip.classList.toggle("active", !off);
      el.boostChip.classList.toggle("open", this._boostOpen);
      el.boostChip.setAttribute("aria-expanded", String(this._boostOpen));
      el.boostValue.textContent = off ? "Off" : `Above ${value}%`;
      el.boostValue.classList.toggle("active", !off);
      el.boostRange.min = String(min);
      el.boostRange.max = String(max);
      el.boostRange.step = String(a.step || 1);
      if (this._boostDrag === null) el.boostRange.value = String(value);
    }
    el.boostPanel.hidden = !boost || !this._boostOpen;
    el.chips.hidden = !temp && !hum && !boost;

    const filter = this._extra("filter");
    const capsule = this._extra("capsule");
    show(el.filter, filter, (s) => `Filter ${this._format(s)}`);
    show(el.capsule, capsule, (s) => `Capsule ${this._format(s)}`);
    el.footer.hidden = !filter && !capsule;
  }

  async _setBoost(value) {
    const id = this._config.humidity_boost;
    if (!id) return;
    this._pending.boost = value;
    this._pending.until = Date.now() + PENDING_MS;
    this._update();
    try {
      await this._call("number", "set_value", id, { value });
    } catch (err) {
      delete this._pending.boost;
      this._update();
      this._toast(err);
    }
  }

  // ---------- actions ----------

  async _setSpeed(idx) {
    const ents = this._entities();
    const actual = this._actual(ents);
    this._pending.idx = idx;
    this._pending.until = Date.now() + PENDING_MS;
    this._update();

    try {
      if (idx === 0) {
        if (actual.on) await this._call("switch", "turn_off", ents.power);
        return;
      }
      if (ents.speed && actual.speedIdx !== idx) {
        await this._call("select", "select_option", ents.speed, {
          option: SPEEDS[idx].key,
        });
      }
      if (!actual.on) await this._call("switch", "turn_on", ents.power);
    } catch (err) {
      delete this._pending.idx;
      this._update();
      this._toast(err);
    }
  }

  async _setMode(mode) {
    const ents = this._entities();
    if (!ents.mode) return;
    this._pending.mode = mode;
    this._pending.until = Date.now() + PENDING_MS;
    this._update();
    try {
      await this._call("select", "select_option", ents.mode, { option: mode });
    } catch (err) {
      delete this._pending.mode;
      this._update();
      this._toast(err);
    }
  }

  _togglePower() {
    const ents = this._entities();
    if (this._view(ents).on) {
      this._setSpeed(0);
    } else {
      // Back on at the speed the unit remembers, else Low.
      const remembered = this._actual(ents).speedIdx;
      this._setSpeed(remembered > 0 ? remembered : 2);
    }
  }

  _call(domain, service, entityId, data = {}) {
    return this._hass.callService(domain, service, { entity_id: entityId, ...data });
  }

  _fire(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  _toast(err) {
    // eslint-disable-next-line no-console
    console.error("bskzephyr-card:", err);
    this._fire("hass-notification", {
      message: `BSK Zephyr: ${(err && err.message) || err}`,
    });
  }
}

if (!customElements.get("bskzephyr-card")) {
  customElements.define("bskzephyr-card", BSKZephyrCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "bskzephyr-card",
    name: "BSK Zephyr",
    description: "Speed slider and mode selector for a BSK Zephyr unit.",
    preview: true,
    documentationURL: "https://github.com/andersonshatch/hass-bskzephyr",
  });
}
