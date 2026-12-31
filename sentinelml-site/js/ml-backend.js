(() => {
  "use strict";

  const DEFAULT_FEATURES = [
    "pkts_sent",
    "pkts_recv",
    "bytes_sent",
    "bytes_recv",
    "conn_freq",
    "conn_duration",
    "unique_dst",
    "new_dst",
    "auth_attempts",
    "failed_auth",
  ];
  const LEVEL_NAMES = ["Normal", "Monitored", "Restricted", "Isolated"];
  const PUBLIC_API_BASE = "https://sentinelml-api-0ja6.onrender.com";
  const API_BASE =
    typeof window.SENTINEL_ML_API_BASE === "string"
      ? window.SENTINEL_ML_API_BASE.replace(/\/+$/, "")
      : "https://sentinelml-api-0ja6.onrender.com";
  const HOST_PATTERN = /^[A-Za-z0-9._-]{1,32}$/;
  const RAW_PROFILES = {
    h1: { size: 620, duration: 4, peers: ["h3"] },
    h2: { size: 540, duration: 3.2, peers: [] },
    h3: { size: 800, duration: 6, peers: ["h1"] },
    h4: { size: 700, duration: 3.8, peers: ["h5"] },
    h5: { size: 500, duration: 5, peers: ["h4"] },
  };

  const originalInit = window.init;
  const originalStep = window.step;
  const originalRender = window.render;
  const originalSetRunMode = window.setRunMode;
  const originalShowDrivers = window.showDrivers;
  if (
    typeof originalInit !== "function" ||
    typeof originalStep !== "function" ||
    typeof originalRender !== "function" ||
    typeof originalSetRunMode !== "function" ||
    typeof originalShowDrivers !== "function"
  ) {
    return;
  }

  const backend = {
    status: "checking",
    info: null,
    features: DEFAULT_FEATURES.slice(),
    hosts: [],
    seqLen: 12,
  };

  let healthPending = false;
  let predictionTimer = 0;
  let predictionInFlight = false;
  let predictionQueued = false;
  let predictionTurn = 0;
  let predictionCursor = 0;
  let simEpoch = 0;
  let replayRequestId = 0;
  let cachedTrainedReplayRows = [];
  let policyValidationId = 0;

  const escHtml = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (char) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
    );

  function apiUrl(path) {
    return `${API_BASE}${path}`;
  }

  async function fetchJsonDetailed(path, options = {}, timeout = 10000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    const startedAt = performance.now();
    try {
      const response = await fetch(apiUrl(path), {
        cache: "no-store",
        ...options,
        signal: controller.signal,
        headers: { Accept: "application/json", ...(options.headers || {}) },
      });
      if (!response.ok) {
        let message = `HTTP ${response.status}`;
        try {
          const body = await response.json();
          if (body && typeof body.detail === "string") message += `: ${body.detail}`;
        } catch {
          // The status code is enough when the backend does not return JSON.
        }
        throw new Error(message);
      }
      const data = await response.json();
      return {
        data,
        status: response.status,
        latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
      };
    } catch (error) {
      if (error && error.name === "AbortError") throw new Error("request timed out");
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function fetchJson(path, options = {}, timeout = 10000) {
    return (await fetchJsonDetailed(path, options, timeout)).data;
  }

  function requireNumber(value, label) {
    const number =
      typeof value === "number"
        ? value
        : typeof value === "string" && value.trim() !== ""
          ? Number(value)
          : NaN;
    if (!Number.isFinite(number)) throw new Error(`Response is missing ${label}.`);
    return number;
  }

  function renderBackendBadge(state, detail) {
    backend.status = state;
    const badge = $("backend-status");
    const label = $("backend-status-text");
    if (!badge || !label) return;
    badge.dataset.state = state;
    label.textContent =
      state === "live"
        ? "ML Backend: Live PyTorch"
        : state === "fallback"
          ? "Browser Fallback"
          : "ML Backend: Checking…";
    badge.title = detail ? `${detail} · Click to check again` : "Click to check the ML backend";
    badge.setAttribute(
      "aria-label",
      `${label.textContent}.${detail ? ` ${detail}.` : ""} Check the ML backend again.`,
    );
  }

  function recordLiveProof(raw, host, status, latencyMs) {
    const json = $("live-proof-json");
    const statusBadge = $("live-proof-status");
    const latencyOutput = $("live-proof-latency");
    const timestamp = $("live-proof-timestamp");
    const source = $("live-proof-source");
    if (!json || !statusBadge || !latencyOutput || !timestamp || !source) return;

    const ok = status >= 200 && status < 300;
    statusBadge.textContent = status === 200 ? "200 OK" : `HTTP ${status}`;
    statusBadge.dataset.state = ok ? "ok" : "waiting";
    latencyOutput.textContent = Number.isFinite(latencyMs) ? `${latencyMs} ms` : "— ms";

    const respondedAt = new Date();
    const iso = respondedAt.toISOString();
    timestamp.dateTime = iso;
    timestamp.textContent = iso.replace("T", " ").replace(/\.\d+Z$/, " UTC");

    const inferenceSource =
      raw && typeof raw.inference_source === "string" ? raw.inference_source : "—";
    source.textContent = `inference_source: ${inferenceSource}`;
    source.title = `Response for ${host || "selected host"}`;

    let formatted;
    try {
      formatted = JSON.stringify(raw, null, 2);
    } catch {
      formatted = String(raw);
    }
    json.textContent = formatted && formatted.length ? formatted : "Empty JSON response";
  }

  function initLiveInspector() {
    const endpoint = $("live-proof-endpoint");
    if (endpoint) endpoint.textContent = `${PUBLIC_API_BASE}/predict`;
    const toggle = $("live-inspector-toggle");
    const body = $("live-inspector-body");
    if (!toggle || !body) return;
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      const nextExpanded = !expanded;
      toggle.setAttribute("aria-expanded", String(nextExpanded));
      body.hidden = !nextExpanded;
      toggle.title = nextExpanded ? "Hide raw PyTorch response" : "Show raw PyTorch response";
    });
  }

  function rawProfile(host, index) {
    return (
      RAW_PROFILES[host] || {
        size: 620 + (index % 3) * 40,
        duration: 4,
        peers: [],
      }
    );
  }

  function buildRawWindow(index) {
    const s = S[index];
    if (!s) return backend.features.map(() => 0);
    const host = nm(index);
    const profile = rawProfile(host, index);
    const p = clamp(Number(s.p) || 0, 0, 1);
    const conn = Math.max(0, Number(s.conn) || Number(s.b) || 0);
    const jitter = (min, max) => min + Math.random() * (max - min);
    const pktsSent = conn * jitter(36, 44) * (1 + 0.6 * p);
    const pktsRecv = pktsSent * jitter(0.86, 1);
    const bytesSent = pktsSent * profile.size * jitter(0.96, 1.04) * (1 + 0.8 * p);
    const bytesRecv = pktsRecv * profile.size * 1.2 * jitter(0.96, 1.04);
    const duration = Math.max(
      0.2,
      profile.duration * (1 - 0.6 * p) * jitter(0.92, 1.06),
    );
    const extra = Math.max(0, Number(s.extra) || 0);
    const uniqueDst = 1 + profile.peers.length + Math.min(12, Math.round(extra));
    const latestNew = Number(s.nd?.[s.nd.length - 1]) || 0;
    const latestFailed = Number(s.fa?.[s.fa.length - 1]) || 0;
    const newDst = Math.max(0, Math.round(latestNew));
    const failedAuth = Math.max(0, Math.round(latestFailed));
    const authAttempts = Math.max(
      0,
      Math.round(
        1.5 + jitter(0, 1) + failedAuth + 14 * Math.max(0, p - 0.35) * jitter(0.6, 1),
      ),
    );
    const raw = {
      pkts_sent: pktsSent,
      pkts_recv: pktsRecv,
      bytes_sent: bytesSent,
      bytes_recv: bytesRecv,
      conn_freq: conn,
      conn_duration: duration,
      unique_dst: uniqueDst,
      new_dst: newDst,
      auth_attempts: authAttempts,
      failed_auth: failedAuth,
    };
    return backend.features.map((name) => {
      const value = raw[name];
      return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0;
    });
  }

  function seedRawSequence(index) {
    const s = S[index];
    if (!s) return;
    s.rawSeq = Array.from({ length: backend.seqLen }, () => buildRawWindow(index));
  }

  function rawSequenceIsValid(s) {
    return (
      Array.isArray(s.rawSeq) &&
      s.rawSeq.length === backend.seqLen &&
      s.rawSeq.every(
        (row) => Array.isArray(row) && row.length === backend.features.length,
      )
    );
  }

  function syncRawSequences() {
    if (!S.length) return;
    S.forEach((s, index) => {
      if (!rawSequenceIsValid(s)) seedRawSequence(index);
    });
  }

  function appendRawWindow(index) {
    const s = S[index];
    if (!s) return;
    if (!rawSequenceIsValid(s)) {
      seedRawSequence(index);
      return;
    }
    s.rawSeq.push(buildRawWindow(index));
    if (s.rawSeq.length > backend.seqLen) {
      s.rawSeq.splice(0, s.rawSeq.length - backend.seqLen);
    }
  }

  function latestRawWindow(index) {
    const s = S[index];
    if (!s) return backend.features.map(() => 0);
    if (!rawSequenceIsValid(s)) seedRawSequence(index);
    return s.rawSeq[s.rawSeq.length - 1].slice();
  }

  function sequenceFor(index) {
    const s = S[index];
    if (!s) return [];
    if (!rawSequenceIsValid(s)) seedRawSequence(index);
    return s.rawSeq.slice(-backend.seqLen).map((row) => row.slice());
  }

  function buildPayloadEdges(hostIndices) {
    const byHost = new Map();
    hostIndices.forEach((index) => byHost.set(nm(index), index));
    const edges = [];
    byHost.forEach((index, host) => {
      const s = S[index];
      const conn = Math.max(0, Number(s.conn) || 0);
      const p = clamp(Number(s.p) || 0, 0, 1);
      edges.push({
        src: host,
        dst: "server",
        flows: Math.max(1, Math.round((conn * 10 * 0.8) / 60)),
      });
      rawProfile(host, index).peers.forEach((peerHost) => {
        if (byHost.has(peerHost)) {
          edges.push({
            src: host,
            dst: peerHost,
            flows: Math.max(1, Math.round(2 + Math.random() * 2)),
          });
        }
      });
      let extra = Math.min(4, Math.max(0, Math.round(Number(s.extra) || 0)));
      if (p > 0.2) {
        for (const dst of byHost.keys()) {
          if (dst === host || extra <= 0) continue;
          edges.push({
            src: host,
            dst,
            flows: Math.max(1, Math.round(1 + 6 * p * Math.random())),
          });
          extra--;
        }
      }
    });
    return edges;
  }

  function buildPredictPayload(index) {
    const hostIndices = [...Array(N).keys()].filter((i) =>
      backend.hosts.includes(nm(i)),
    );
    const windowPayload = {};
    hostIndices.forEach((i) => {
      windowPayload[nm(i)] = latestRawWindow(i);
    });
    return {
      host: nm(index),
      sequence: sequenceFor(index),
      window: windowPayload,
      edges: buildPayloadEdges(hostIndices),
      previous_risk: Number(clamp(Number(S[index].risk) || 0, 0, 100).toFixed(2)),
    };
  }

  function normalizePrediction(raw, host) {
    if (!raw || typeof raw !== "object") throw new Error("Prediction response was empty.");
    const lstm = clamp(requireNumber(raw.lstm_risk, "lstm_risk"), 0, 100);
    const gnn = clamp(requireNumber(raw.gnn_risk, "gnn_risk"), 0, 100);
    const auth = clamp(requireNumber(raw.auth_risk, "auth_risk"), 0, 100);
    const traffic = clamp(requireNumber(raw.traffic_risk, "traffic_risk"), 0, 100);
    const fused = clamp(requireNumber(raw.fused_risk, "fused_risk"), 0, 100);
    const rawFused = Math.max(
      0,
      Number.isFinite(Number(raw.fused_risk_raw)) ? Number(raw.fused_risk_raw) : fused,
    );
    const drivers = Array.isArray(raw.top_drivers)
      ? raw.top_drivers
          .map((driver) => ({
            feature:
              driver && typeof driver.feature === "string" ? driver.feature.slice(0, 40) : "",
            share_pct: Number(driver?.share_pct),
            z_score: Number(driver?.z_score),
          }))
          .filter(
            (driver) =>
              /^[A-Za-z0-9_ .-]+$/.test(driver.feature) &&
              Number.isFinite(driver.share_pct),
          )
          .sort((a, b) => b.share_pct - a.share_pct)
      : [];
    return {
      host: host,
      lstm_risk: lstm,
      gnn_risk: gnn,
      auth_risk: auth,
      traffic_risk: traffic,
      fused_risk_raw: rawFused,
      fused_risk: fused,
      top_drivers: drivers,
    };
  }

  function applyBackendFields(s) {
    const prediction = s.prediction;
    s.L = prediction.lstm_risk;
    s.G = prediction.gnn_risk;
    s.A = prediction.auth_risk;
    s.T = prediction.traffic_risk;
    s.raw = prediction.fused_risk_raw;
    s.risk = prediction.fused_risk;
  }

  function applyPrediction(index, prediction) {
    const s = S[index];
    if (!s || nm(index) !== prediction.host) return;
    s.prediction = prediction;
    s.backendActive = true;
    applyBackendFields(s);
    respond(s, index);
    originalRender();
  }

  function clearBackendScores() {
    S.forEach((s) => {
      s.backendActive = false;
      s.prediction = null;
    });
  }

  function applyLiveFromStep(s) {
    if (backend.status !== "live" || !s.backendActive || !s.prediction) return false;
    applyBackendFields(s);
    return true;
  }

  function applyHealthInfo(info) {
    if (!info || info.status !== "ok") {
      throw new Error("Health check did not return status ok");
    }
    const features =
      Array.isArray(info.features) &&
      info.features.length &&
      info.features.every((name) => typeof name === "string")
        ? info.features.slice()
        : null;
    const hosts = Array.isArray(info.hosts)
      ? [
          ...new Set(
            info.hosts.filter(
              (host) => typeof host === "string" && HOST_PATTERN.test(host),
            ),
          ),
        ]
      : [];
    if (!features) throw new Error("Health check returned no feature list");
    if (!hosts.length) throw new Error("Health check returned no supported hosts");
    const seqLength = Number(info.seq_len);
    backend.info = info;
    backend.features = features;
    backend.hosts = hosts;
    backend.seqLen =
      Number.isInteger(seqLength) && seqLength > 0 && seqLength <= 60 ? seqLength : 12;
    syncRawSequences();
  }

  function clearPredictionTimer() {
    if (predictionTimer) {
      clearTimeout(predictionTimer);
      predictionTimer = 0;
    }
  }

  function setFallback(error) {
    clearPredictionTimer();
    predictionQueued = false;
    clearBackendScores();
    const message = error && error.message ? error.message : "Backend unavailable";
    renderBackendBadge("fallback", message);
    if (S.length) originalRender();
  }

  function noteBackendFailure(error) {
    const message = error && error.message ? error.message : "Backend unavailable";
    if (backend.status === "live") setFallback(error);
    else renderBackendBadge("fallback", message);
  }

  function supportedIndices() {
    if (runMode !== "live") return [];
    return [...Array(N).keys()].filter((index) => backend.hosts.includes(nm(index)));
  }

  function schedulePrediction(delay = 450, urgent = false) {
    if (urgent) predictionQueued = true;
    if (backend.status !== "live" || runMode !== "live" || paused) return;
    if (predictionInFlight) return;
    clearPredictionTimer();
    predictionTimer = setTimeout(runNextPrediction, urgent || predictionQueued ? 0 : delay);
  }

  async function runNextPrediction() {
    predictionTimer = 0;
    if (backend.status !== "live" || runMode !== "live" || paused) return;
    const supported = supportedIndices();
    if (!supported.length) return;

    let index;
    if (supported.includes(sel) && predictionTurn % 2 === 0) {
      index = sel;
    } else {
      index = supported[predictionCursor++ % supported.length];
    }
    predictionTurn++;

    const epoch = simEpoch;
    let failed = false;
    predictionInFlight = true;
    try {
      const payload = buildPredictPayload(index);
      window.sentinelLastPredictEdges = payload.edges;
      const response = await fetchJsonDetailed(
        "/predict",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        10000,
      );
      recordLiveProof(response.data, payload.host, response.status, response.latencyMs);
      if (epoch === simEpoch && runMode === "live" && backend.status === "live") {
        applyPrediction(index, normalizePrediction(response.data, payload.host));
      }
    } catch (error) {
      if (epoch === simEpoch && runMode === "live" && backend.status === "live") {
        failed = true;
        setFallback(error);
      }
    } finally {
      predictionInFlight = false;
    }

    if (failed) return;
    if (backend.status === "live" && runMode === "live" && !paused) {
      const urgent = predictionQueued || epoch !== simEpoch;
      predictionQueued = false;
      schedulePrediction(urgent ? 0 : 450);
    }
  }

  async function checkBackendHealth(showChecking = false) {
    if (healthPending) return;
    healthPending = true;
    if (showChecking && backend.status !== "live") {
      renderBackendBadge("checking", "Contacting FastAPI backend");
    }
    try {
      const info = await fetchJson("/health", {}, 8000);
      applyHealthInfo(info);
      clearPredictionTimer();
      renderBackendBadge("live", "FastAPI health 200 OK · PyTorch models ready");
      if (runMode === "live") schedulePrediction(0, true);
    } catch (error) {
      setFallback(error);
    } finally {
      healthPending = false;
    }
  }

  function normalizeReplayRows(windows) {
    if (!Array.isArray(windows)) return [];
    const parsed = windows
      .map((row) => {
        if (!row || typeof row !== "object") return null;
        const host = typeof row.host === "string" ? row.host.trim() : "";
        if (!HOST_PATTERN.test(host)) return null;
        const t = Number(row.t);
        const conn = Number(row.conn_freq);
        const lstm = Number(row.lstm_risk);
        const gnn = Number(row.gnn_risk);
        const risk = Number(row.risk);
        if (![t, conn, lstm, gnn, risk].every(Number.isFinite)) return null;
        const status =
          typeof row.status === "string" ? row.status.trim().slice(0, 32) : "";
        const level =
          typeof row.level === "string" || typeof row.level === "number"
            ? String(row.level).trim().slice(0, 32)
            : status;
        return {
          t,
          host,
          conn_freq: conn,
          lstm_risk: clamp(lstm, 0, 100),
          gnn_risk: clamp(gnn, 0, 100),
          risk: clamp(risk, 0, 100),
          level,
          status,
          attack_active: String(row.label).trim() === "1",
        };
      })
      .filter(Boolean)
      .filter((row) => row.host === "h4" && row.t >= 2380 && row.t <= 2660)
      .sort((a, b) => a.t - b.t);
    return parsed;
  }

  function mergeTrainedReplay(apiRows) {
    return [
      ...apiRows.map((row) => ({ ...row })),
      ...defaultReplayRows().filter((row) => row.host !== "h4"),
    ].sort(
      (a, b) =>
        a.t - b.t || a.host.localeCompare(b.host, undefined, { numeric: true }),
    );
  }

  async function loadTrainedReplay(requestId) {
    const status = $("replay-status");
    if (status) status.textContent = "Fetching the recorded trained run from FastAPI…";
    try {
      const raw = await fetchJson(
        "/replay?host=h4&t_min=2380&t_max=2660",
        {},
        12000,
      );
      if (requestId !== replayRequestId || runMode !== "replay") return;
      const rows = normalizeReplayRows(raw && raw.windows);
      if (!rows.length) throw new Error("Replay response contained no usable h4 windows");
      cachedTrainedReplayRows = rows;
      const wantedWindow = replayWindow;
      const wasPlaying = paused === 0;
      installReplayRows(
        mergeTrainedReplay(rows),
        "FastAPI trained replay · h4 live rows",
      );
      if (wantedWindow > +$("replay-scrubber").min) applyReplayWindow(wantedWindow);
      if (wasPlaying) {
        paused = 0;
        $("replay-toggle").textContent = "Pause";
        resetTimer();
      }
      $("replay-status").textContent = `PyTorch trained replay · h4: ${rows.length.toLocaleString()} recorded windows · other endpoints: browser illustration`;
    } catch (error) {
      if (requestId !== replayRequestId || runMode !== "replay") return;
      noteBackendFailure(error);
      if (cachedTrainedReplayRows.length) {
        const wantedWindow = replayWindow;
        const wasPlaying = paused === 0;
        installReplayRows(
          mergeTrainedReplay(cachedTrainedReplayRows),
          "Cached trained replay · h4",
        );
        if (wantedWindow > +$("replay-scrubber").min) {
          applyReplayWindow(wantedWindow);
        }
        if (wasPlaying) {
          paused = 0;
          $("replay-toggle").textContent = "Pause";
          resetTimer();
        }
        $("replay-status").textContent = `Cached PyTorch replay · FastAPI refresh failed (${error.message}) · h4 rows are recorded`;
      } else {
        $("replay-status").textContent = `Browser fallback · FastAPI replay unavailable (${error.message}). Showing the built-in illustrative h4 trace.`;
      }
    }
  }

  function showDrivers(s) {
    const live =
      backend.status === "live" &&
      s &&
      s.backendActive &&
      s.prediction &&
      s.prediction.top_drivers.length;
    const caption = $("driver-caption");
    const method = $("driver-method");
    const tag = $("driver-tag");
    const note = $("driver-note");
    if (!live) {
      if (caption) caption.textContent = "Simulated contribution for";
      if (method) method.textContent = "(SHAP-style)";
      if (tag) tag.textContent = "FEATURE IMPACT";
      if (note) note.hidden = true;
      originalShowDrivers(s);
      return;
    }
    const rows = s.prediction.top_drivers.slice(0, 5);
    const maxShare = Math.max(...rows.map((row) => row.share_pct), 0);
    if (caption) caption.textContent = "Live PyTorch deviation for";
    if (method) method.textContent = "(z-score deviation)";
    if (tag) tag.textContent = "PYTORCH LIVE";
    $("driver-node").textContent = nm(sel);
    $("drivers").innerHTML = rows
      .map((row) => {
        const share = clamp(row.share_pct, 0, 100);
        const width = maxShare > 0 ? Math.max(4, Math.round((share / maxShare) * 100)) : 0;
        return `<div class="driver-row"><span class="driver-label">${escHtml(row.feature)}</span><span class="driver-track"><i style="width:${width}%"></i></span><span class="driver-value">${share.toFixed(1)}%</span></div>`;
      })
      .join("");
    if (note) {
      note.textContent = "Share of total feature deviation (z-scores); not SHAP.";
      note.hidden = false;
    }
  }

  function choosePolicyHost() {
    const selected =
      runMode === "replay" && replayHosts.length
        ? replayHosts[sel] || "h4"
        : nm(sel);
    if (backend.hosts.includes(selected)) return selected;
    if (backend.hosts.includes("h4")) return "h4";
    return backend.hosts[0] || "h4";
  }

  function normalizePolicyPreview(raw, requestedHost) {
    if (!raw || typeof raw !== "object" || !raw.windows_per_level) {
      throw new Error("Dry-run response is missing preview counts");
    }
    const counts = {};
    LEVEL_NAMES.forEach((name) => {
      const value = Number(raw.windows_per_level[name]);
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(`Dry-run response is missing the ${name} count`);
      }
      counts[name] = Math.round(value);
    });
    const first = {};
    const rawFirst =
      raw.first_window_at_level && typeof raw.first_window_at_level === "object"
        ? raw.first_window_at_level
        : {};
    LEVEL_NAMES.forEach((name) => {
      const value = Number(rawFirst[name]);
      if (Number.isFinite(value) && value >= 0) first[name] = Math.round(value);
    });
    const windows = Number(raw.windows);
    if (!Number.isFinite(windows) || windows < 0) {
      throw new Error("Dry-run response is missing the window total");
    }
    const responseHost =
      typeof raw.host === "string" && HOST_PATTERN.test(raw.host)
        ? raw.host
        : requestedHost;
    const note = typeof raw.note === "string" ? raw.note.slice(0, 240) : "";
    return {
      host: responseHost,
      windows: Math.round(windows),
      counts,
      first,
      note: note ? note.charAt(0).toUpperCase() + note.slice(1) : "",
    };
  }

  function renderPolicyPreview(preview) {
    const container = $("policy-preview");
    if (!container) return;
    if (!preview) {
      container.hidden = true;
      container.innerHTML = "";
      return;
    }
    container.hidden = false;
    const firstParts = LEVEL_NAMES.filter(
      (name) => preview.first[name] !== undefined,
    ).map((name) => `${name} t=${preview.first[name]}`);
    container.innerHTML = `<div class="policy-preview-head"><span>Recorded-risk preview · <b>${escHtml(preview.host)}</b></span><span>${preview.windows.toLocaleString()} windows</span></div><div class="policy-counts">${LEVEL_NAMES.map(
      (name, index) =>
        `<div class="policy-count" data-level="${index}"><span>${name}</span><b>${preview.counts[name].toLocaleString()}</b></div>`,
    ).join("")}</div>${
      firstParts.length
        ? `<p class="policy-preview-note">First reached: ${escHtml(firstParts.join(" · "))}</p>`
        : ""
    }${
      preview.note ? `<p class="policy-preview-note">${escHtml(preview.note)}</p>` : ""
    }`;
  }

  async function validatePolicy({ dryRun = true } = {}) {
    const requestId = ++policyValidationId;
    renderPolicyPreview(null);
    try {
      validatedResponsePolicy = parseResponsePolicy($("playground-rule").value);
    } catch (error) {
      validatedResponsePolicy = null;
      $("policy-status").dataset.state = "error";
      $("policy-status").textContent = error.message;
      $("apply-policy").disabled = true;
      return false;
    }

    const policy = validatedResponsePolicy;
    $("policy-json").textContent = JSON.stringify(
      {
        schema_version: "sentinelml.response-policy/v1",
        thresholds: {
          monitor_above: policy.thresholds.monitor,
          restrict_above: policy.thresholds.restrict,
          isolate_above: policy.thresholds.isolate,
        },
        rules: policy.clauses,
      },
      null,
      2,
    );
    if (!dryRun) {
      $("policy-status").dataset.state = "";
      $("policy-status").textContent =
        "Policy syntax is valid. Select Validate policy to preview its impact on recorded risk before applying.";
      $("apply-policy").disabled = true;
      return true;
    }

    const host = choosePolicyHost();
    $("apply-policy").disabled = true;
    $("policy-status").dataset.state = "";
    $("policy-status").textContent = `Valid policy. Requesting a recorded-risk preview for ${host}…`;
    try {
      const raw = await fetchJson(
        "/policy/dry-run",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monitor_above: policy.thresholds.monitor,
            restrict_above: policy.thresholds.restrict,
            isolate_above: policy.thresholds.isolate,
            host,
          }),
        },
        8000,
      );
      if (requestId !== policyValidationId) return false;
      const preview = normalizePolicyPreview(raw, host);
      renderPolicyPreview(preview);
      $("policy-status").dataset.state = "success";
      $("policy-status").textContent = `Validated for ${preview.host}. Review the preview counts before applying.`;
      $("apply-policy").disabled = false;
      return true;
    } catch (error) {
      if (requestId !== policyValidationId) return false;
      noteBackendFailure(error);
      renderPolicyPreview(null);
      $("policy-status").dataset.state = "warning";
      $("policy-status").textContent = `Valid policy. Live preview unavailable (${error.message}). Applying will use browser thresholds.`;
      $("apply-policy").disabled = false;
      return true;
    }
  }

  function applyPolicy() {
    if (!validatedResponsePolicy) return;
    Object.assign(riskThresholds, validatedResponsePolicy.thresholds);
    $("active-thresholds").textContent = `Active thresholds: Monitor ${riskThresholds.monitor} · Restrict ${riskThresholds.restrict} · Isolate ${riskThresholds.isolate}`;
    $("policy-status").dataset.state = "success";
    $("policy-status").textContent =
      "Policy applied. The live simulator now uses these risk thresholds.";
    originalRender();
  }

  window.init = function initWithBackend() {
    simEpoch++;
    window.sentinelLastPredictEdges = null;
    clearPredictionTimer();
    predictionQueued = false;
    clearBackendScores();
    originalInit();
    syncRawSequences();
    if (runMode === "live") schedulePrediction(0, true);
  };

  window.step = function stepWithBackend() {
    const modeBefore = runMode;
    originalStep();
    if (modeBefore === "live" && runMode === "live") {
      S.forEach((_, index) => appendRawWindow(index));
    }
  };

  window.setRunMode = function setRunModeWithBackend(mode) {
    replayRequestId++;
    clearPredictionTimer();
    predictionQueued = false;
    if (mode === "replay") clearBackendScores();
    originalSetRunMode(mode);
    if (mode === "replay") loadTrainedReplay(replayRequestId);
    else schedulePrediction(0, true);
  };

  window.showDrivers = showDrivers;
  window.validatePlayground = validatePolicy;
  window.sentinelApplyLivePrediction = applyLiveFromStep;

  $("backend-status")?.addEventListener("click", () => checkBackendHealth(true));
  $("validate-policy")?.addEventListener("click", () => validatePolicy());
  $("apply-policy").onclick = applyPolicy;
  $("playground-rule").addEventListener("input", () => {
    policyValidationId++;
    renderPolicyPreview(null);
  });
  $("replay-file")?.addEventListener(
    "change",
    () => {
      replayRequestId++;
    },
    true,
  );

  document.addEventListener("click", (event) => {
    const target =
      event.target instanceof Element
        ? event.target.closest(
            "#net [data-i], #net [data-infra], #tb tr.row, #bAtt, #bOne, #bStop, #bDemo, #bReset, #bPause",
          )
        : null;
    if (!target) return;
    queueMicrotask(() => {
      if (target.id === "bPause") {
        if (paused) clearPredictionTimer();
        else schedulePrediction(0, true);
      } else {
        schedulePrediction(0, true);
      }
    });
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && ["ls", "gs", "fs", "ds"].includes(target.id)) {
      schedulePrediction(0, true);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearPredictionTimer();
    } else if (backend.status === "live" && runMode === "live" && !paused) {
      schedulePrediction(0, true);
    }
  });

  initLiveInspector();
  syncRawSequences();
  renderPolicyPreview(null);
  $("apply-policy").disabled = true;
  $("policy-status").dataset.state = "";
  $("policy-status").textContent =
    "Policy syntax is valid. Select Validate policy to preview its impact on recorded risk before applying.";

  setInterval(() => {
    if (!document.hidden && backend.status === "fallback") checkBackendHealth();
  }, 30000);

  checkBackendHealth();
})();
