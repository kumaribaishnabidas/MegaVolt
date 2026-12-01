# MegaVolt project walkthrough

The narrated, captioned walkthrough is included with the public landing page.

- Video: `/megavolt-walkthrough.mp4`
- Poster: `/megavolt-walkthrough-poster.jpg`
- English captions: `/megavolt-walkthrough.vtt`
- Runtime: about 4 minutes 42 seconds
- Format: 1280 × 720, H.264 video with AAC narration

The video uses original animated diagrams and charts generated from the deterministic MegaVolt demo seed. It is a project explanation, not a screen recording. Every result is labelled synthetic; no live meter data, real station availability, or physical charger control is shown or implied.

## Chapters

1. The evening peak
2. One model, clear inputs
3. A separate demo organization
4. Different vehicles, different windows
5. How coordination is evaluated
6. Run a prepared scenario
7. Compare the curves
8. Read the site headroom
9. Check another site and scenario
10. History, assistant and next steps

The narration explains the project problem, the two demo sites, vehicle requests and power limits, OR-Tools CP-SAT scheduling, simulated-time operation, baseline and coordinated demand, configured capacity headroom, history and the assistant. The result discussion distinguishes a configured software scheduling ceiling from a real equipment rating.

## Rebuild or replace the video

The reproducible generator and its Python dependencies are in `tools/video/`. It creates a fresh in-memory database, runs the deterministic demo seed and builds the video assets without changing a live database. From the repository root, install `tools/video/requirements.txt`, then run:

```sh
python tools/video/generate_walkthrough.py
```

The landing page serves these local assets by default. Optional `VITE_PROTOTYPE_VIDEO_URL`, `VITE_PROTOTYPE_VIDEO_POSTER` and `VITE_PROTOTYPE_VIDEO_CAPTIONS` settings can point to hosted replacements.
