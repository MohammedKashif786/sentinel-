# ML-Driven Adaptive Endpoint Security (LSTM + GNN + NLP policies)

## Live FastAPI backend
The browser simulator in `sentinelml-site/index.html` connects to the FastAPI PyTorch backend at https://sentinelml-api-0ja6.onrender.com.

- **Health badge**: on load, `GET /health` sets the badge to **ML Backend: Live PyTorch** when the backend returns 200, or **Browser Fallback** when it is asleep or unreachable.
- **Live Simulation**: sends `POST /predict` with the selected host, 12-window feature sequence, latest per-host windows, communication edges, and previous risk. Returned LSTM, GNN, authentication, traffic, fused risk, and top feature drivers update the dashboard.
- **Replay Trained Run**: loads `GET /replay?host=h4&t_min=2380&t_max=2660`. The recorded h4 rows replace the built-in h4 trace; other endpoints remain a browser illustration.
- **Admin Policy**: **Validate policy** calls `POST /policy/dry-run` and shows the Normal / Monitored / Restricted / Isolated window counts before applying thresholds to the simulator.
- **Live Backend Proof**: the top bar and sidebar footer link directly to the FastAPI service and its `/docs`. The collapsible **Live API Inspector** below the metric cards shows the `/predict` endpoint, HTTP status, measured latency, timestamp, and latest raw JSON response after every successful prediction.

If the backend is sleeping, offline, or a request fails, the dashboard automatically falls back to the browser-side simulation. The backend must allow the dashboard origin with CORS; production currently allows `https://sentinel-sentinelml-site.vercel.app`. For local preview, run `python scripts/preview_server.py 4174` from the repository root; it serves `sentinelml-site` and proxies `/api`-style requests through `/ml-api` so local origins can use the live backend without changing its CORS settings.

## 3D topology stage
The **Network** card on the Live simulation page has a **2D / 3D** toggle. 2D stays the default and the fallback; 3D is loaded lazily on first use from `sentinelml-site/js/topology3d.js`, unmounts its WebGL canvas when you return to 2D, and falls back to 2D on WebGL context loss or render errors. **Expand Stage** opens a 75vh viewfinder stage for live demos (Esc, the backdrop, or Collapse Stage closes it), including a mirrored **Attack** control so attacks can be started without leaving the expanded view.

The stage uses React Three Fiber, Drei, and procedural Three.js geometry/shaders only (no external models, HDRIs, or texture URLs). Its source lives in `tools/topology3d/`. Rebuild the committed browser bundle after editing that source:

    cd tools/topology3d
    npm install
    npm run typecheck
    npm run build

The live PyTorch `/predict` payload edges are published on `window.sentinelLastPredictEdges` by `ml-backend.js`, so the 3D GraphSAGE conduits follow the real active edges during live simulation and use the same profile/extra-edge derivation when replaying or running in browser fallback. Camera presets are **Hero**, **Top-Down**, **Focus Selected**, and **Reset**; clicking any endpoint pod selects it exactly like the 2D graph.

## Browser simulator preview
Open the latest SentinelML browser preview: https://sentinelml-visual-redesign-sentinelml-updated-e881664f5b9a9813.v0.build

This is the v0 workspace preview, not a production deployment. The link is available while the preview service is running; for a permanent public URL, deploy the project to Vercel.

## Path A - runs on Windows directly (no Mininet needed)
Uses a Python simulator that produces the same telemetry format as the Mininet lab.

    python -m venv venv
    venv\Scripts\activate
    pip install -r requirements.txt
    python simulate_data.py        # 1. creates data/telemetry.csv + data/edges.csv
    python train.py                # 2. trains LSTM autoencoder + GraphSAGE GNN
    python run_pipeline.py         # 3. risk scores, fusion, policies, response, plots, metrics
    streamlit run dashboard.py     # 4. live dashboard

If `pip install torch_geometric` complains, install torch first, then torch_geometric.
The LLM is optional: with Ollama running (`ollama pull llama3.2`) policies are parsed by the LLM,
otherwise a rule-based parser is used automatically.

## Path B - real Mininet network (Ubuntu VM or WSL2)
    sudo apt install mininet openvswitch-switch curl nmap iperf3
    sudo python3 mininet_lab/topology.py     # builds topology, generates traffic, writes data/*.csv
then run steps 2-4 above on the new data (use the Python venv, not sudo).
`mininet_lab/response.py` shows how Restrict / Isolate / Restore become Open vSwitch flow rules.

## Output files (outputs/)
- risk_timeline.png     risk of all hosts + adaptive response of h4
- model_scores_h4.png   LSTM, GNN and fused risk for h4
- results.csv           every host and window with all scores and status
- pipeline_output.txt   console report: metrics, policies, response log
