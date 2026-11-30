# MegaVolt prototype explanation video — storyboard and recording script

**Target runtime:** 4 minutes 45 seconds  
**Project:** TX-ELE-03 · EV Charging Load Coordination System for Residential Apartments and IT Park Campuses  
**Theme:** Smart Grid + EV Infrastructure  
**Status:** Recording package only; this is not a finished video.

## Production rules
- Record the actual deployed or locally running MegaVolt application.
- Use demonstration data only when labelled synthetic.
- Do not stage fake live telemetry, physical charger actuation, relay operation or transformer protection.
- Hide credentials, tokens and personal data.
- Record at 1920×1080, 30 fps; add captions and export MP4 (H.264/AAC).
- Configure the player with VITE_PROTOTYPE_VIDEO_URL; optional poster and captions variables are documented below.

## Scene-by-scene narration

| Time | Visual / recording action | Narration |
|---|---|---|
| 0:00–0:25 | Landing page and project title | “This is MegaVolt, our TX-ELE-03 project: an EV charging load coordination system for residential apartments and IT Park campuses. It combines Electrical Engineering, software and data analysis.” |
| 0:25–0:55 | Diagram of building demand plus EV requests | “Several vehicles may request charging during the same evening period. Unmanaged coincident demand can add pressure to a site's electrical capacity.” |
| 0:55–1:25 | Actual architecture and stack | “MegaVolt models building load, a configured scheduling ceiling and each vehicle's charging request. It uses React, FastAPI, PostgreSQL and Google OR-Tools CP-SAT.” |
| 1:25–1:55 | EV fleet and request fields | “Each request includes an availability window, requested energy and charging power limit. These constraints determine feasible charging allocations.” |
| 1:55–2:35 | Run a prepared scenario | “The optimizer first minimizes priority-weighted unmet energy, then minimizes load-sensitive slot cost while preserving the first-stage result. Infeasible energy is reported.” |
| 2:35–3:15 | Actual baseline/coordinated chart | “The simulation compares baseline demand with the coordinated schedule. The configured site limit is a scheduling ceiling, not a transformer rating or sanctioned-load determination.” |
| 3:15–3:45 | Analytics and history | “Load analytics and saved simulation history support repeatable scenario comparison and transparent reporting.” |
| 3:45–4:15 | AI assistant if configured, otherwise show status | “When an AI provider is configured, the assistant can explain project concepts and authorized simulation results. It must not invent measurements.” |
| 4:15–4:45 | Return to landing page | “MegaVolt is a software scheduling and simulation prototype. It does not control physical chargers or implement relay protection. Its contribution is to demonstrate capacity-aware EV charging coordination under explicit constraints.” |

## Recording checklist
- [ ] Confirm deployed commit and API health.
- [ ] Prepare a reproducible synthetic evening-peak scenario.
- [ ] Verify optimizer output before recording charts.
- [ ] Record landing page, EV requests, optimization, simulation, analytics and history.
- [ ] Record AI only if provider status is available.
- [ ] Add captions and project title cards.
- [ ] Review claims against implemented functionality.
- [ ] Export and host the final video.
- [ ] Set VITE_PROTOTYPE_VIDEO_URL and redeploy.

## Player configuration
- VITE_PROTOTYPE_VIDEO_URL: public browser-playable MP4 URL.
- VITE_PROTOTYPE_VIDEO_POSTER: optional poster image URL.
- VITE_PROTOTYPE_VIDEO_CAPTIONS: optional WebVTT captions URL.

Until a real video URL is configured, the landing page displays a “video is being prepared” fallback and links to this storyboard.
