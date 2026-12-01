"""Render the accessible MegaVolt demo walkthrough using deterministic seed data.

Install the packages in tools/video/requirements.txt, then run from the repository
root with network access for Microsoft Edge TTS. The video never reads production
data or the live demo database.
"""
from __future__ import annotations

import asyncio
import json
import math
import subprocess
import sys
import wave
from pathlib import Path

import edge_tts
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
PUBLIC = ROOT / "frontend" / "public"
WORK = ROOT / "tools" / "video" / "build"
VOICE = "en-IN-NeerjaNeural"
WIDTH, HEIGHT, FPS = 1280, 720, 12

sys.path.insert(0, str(BACKEND))
from app.database import Base  # noqa: E402
from app.demo_seed import ensure_demo_seeded  # noqa: E402
from app.models import DemoLoadProfile, DemoSimulationRun, DemoSite, DemoVehicle  # noqa: E402


INK = (10, 26, 43)
PANEL = (17, 42, 62)
PANEL2 = (22, 54, 76)
CYAN = (47, 207, 222)
TEAL = (66, 221, 182)
GOLD = (250, 186, 88)
ROSE = (255, 126, 142)
WHITE = (242, 249, 252)
MUTED = (163, 186, 200)
GRID = (36, 65, 83)

NARRATION = [
    ("The evening peak", "Several vehicles can arrive home or finish work at the same time. If they all begin charging together, EV demand can overlap with the building’s own evening load. MegaVolt helps teams study that scheduling problem with explicit vehicle windows and a configurable site ceiling. It is a software prototype, not a charger controller.", "peak"),
    ("One model, clear inputs", "The workflow brings together a site profile, vehicle requests and a scheduling limit. Each request has an arrival time, a departure time, an energy target, a maximum charging power and a priority. Keeping those inputs visible makes it easier to understand why a schedule makes a particular trade-off.", "architecture"),
    ("A separate demo organization", "The judge environment opens in its own demonstration organization with two synthetic Bhubaneswar sites: a residential apartment and an IT park campus. Their fleets, load profiles, capacity settings and saved simulation histories are separate. Every location and measurement shown here is illustrative, not verified site data.", "sites"),
    ("Different vehicles, different windows", "The seeded fleet includes five electric cars, five two-wheelers and two three-wheelers. Their battery sizes and charging power limits differ, and each request has its own arrival and departure window. Evening examples cover six to ten PM, when coincident building and vehicle demand is useful to inspect.", "fleet"),
    ("How coordination is evaluated", "MegaVolt sends the scenario to its constrained scheduling model using OR-Tools CP-SAT. The model works within the supplied time windows, charger power limits, requested energy, priority weights and site ceiling. It returns a schedule plus any energy that could not fit. Nothing is sent to physical charging equipment.", "constraints"),
    ("Run a prepared scenario", "A judge can start with a saved evening scenario rather than entering a fleet by hand. The demo session is authenticated and limited to seeded demo identities. Role switching lets viewers inspect the owner, operator, facility, organization and platform demo roles, while their permissions stay inside the demo tenant.", "run"),
    ("Compare the curves", "In the seeded apartment evening run, the uncoordinated synthetic curve peaks at 105.1 kilowatts. The coordinated curve peaks at the configured 95 kilowatt ceiling, while all 93.5 kilowatt-hours requested in that scenario are delivered. These figures describe this optimizer run only; they are not measured grid results.", "curves"),
    ("Read the site headroom", "The load analytics screen pairs the hourly building profile with the selected site ceiling and shows available headroom. You can compare the baseline and coordinated demand curves, then review energy delivered and unmet energy. For this apartment example, the evening building profile peaks at 82 kilowatts, leaving 13 kilowatts below its configured ceiling.", "analytics"),
    ("Check another site and scenario", "Results depend on each site and each scenario. In one seeded campus peak run, the baseline reaches 202.9 kilowatts and the coordinated schedule reaches 202.0. The run still has four slots above its configured 210 kilowatt ceiling. Coordination does not guarantee a reduction or prove that electrical equipment is protected.", "campus"),
    ("History, assistant and next steps", "Saved runs can be compared later. The demo assistant answers sample questions from the selected site’s actual synthetic simulation records and labels its answers as synthetic. Notifications are in-app examples, and station discovery is marked unavailable. MegaVolt’s contribution is a transparent way to explore capacity-aware charging schedules.", "finish"),
]


def font(size: int, bold: bool = False):
    candidates = [
        Path("C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf"),
        Path("C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf"),
    ]
    for candidate in candidates:
        if candidate.exists():
            return ImageFont.truetype(str(candidate), size=size)
    return ImageFont.load_default()


FONTS = {size: (font(size), font(size, True)) for size in (14, 16, 18, 20, 22, 24, 28, 32, 38, 46, 54, 64)}


def load_seed():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, autoflush=False)()
    ensure_demo_seeded(db)
    sites = {site.name: site for site in db.query(DemoSite).all()}
    residential = sites["Residential Apartment"]
    campus = sites["IT Park Campus"]
    apartment_run = db.query(DemoSimulationRun).filter_by(id="demo-run-01").one()
    campus_run = db.query(DemoSimulationRun).filter_by(id="demo-run-04").one()
    profile = db.query(DemoLoadProfile).filter_by(site_id=residential.id).one()
    vehicles = db.query(DemoVehicle).order_by(DemoVehicle.id).all()
    data = {
        "apartment": {
            "name": residential.name,
            "limit": residential.site_limit_kw,
            "profile": profile.values_json,
            "baseline": apartment_run.result_json["uncontrolled_total_load_kw"],
            "coordinated": apartment_run.result_json["coordinated_total_load_kw"],
            "metrics": apartment_run.metrics_json,
        },
        "campus": {
            "name": campus.name,
            "limit": campus.site_limit_kw,
            "metrics": campus_run.metrics_json,
            "baseline": campus_run.result_json["uncontrolled_total_load_kw"],
            "coordinated": campus_run.result_json["coordinated_total_load_kw"],
        },
        "fleet": [{"name": x.name, "type": x.vehicle_type, "battery": x.battery_capacity_kwh,
                   "power": x.max_power_kw, "arrival": x.arrival_slot, "departure": x.departure_slot,
                   "energy": x.required_energy_kwh, "priority": x.priority} for x in vehicles],
    }
    db.close()
    engine.dispose()
    return data


def line(draw, points, fill, width=4):
    if len(points) >= 2:
        draw.line(points, fill=fill, width=width, joint="curve")
        radius = max(3, width // 2 + 1)
        for x, y in points:
            draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=fill)


def rounded(draw, box, fill, radius=18, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def centered(draw, box, text, f, fill, anchor="mm"):
    x = (box[0] + box[2]) / 2
    y = (box[1] + box[3]) / 2
    draw.text((x, y), text, font=f, fill=fill, anchor=anchor)


def wrapped(draw, text, f, max_width):
    words, rows, current = text.split(), [], ""
    for word in words:
        trial = (current + " " + word).strip()
        if draw.textbbox((0, 0), trial, font=f)[2] > max_width and current:
            rows.append(current)
            current = word
        else:
            current = trial
    if current:
        rows.append(current)
    return rows


def caption_for(scene, local_seconds):
    groups = scene["caption_groups"]
    for start, end, text in groups:
        if start <= local_seconds < end:
            return text
    return ""


def draw_chart(draw, box, baseline, coordinated, ceiling, progress=1.0, max_value=None):
    x0, y0, x1, y1 = box
    rounded(draw, box, PANEL, 18, GRID, 1)
    max_value = max_value or max(max(baseline), max(coordinated), ceiling) * 1.12
    inner = (x0 + 54, y0 + 28, x1 - 24, y1 - 40)
    for fraction in (0.25, 0.5, 0.75):
        y = int(inner[3] - fraction * (inner[3] - inner[1]))
        draw.line((inner[0], y, inner[2], y), fill=GRID, width=1)
    draw.line((inner[0], inner[3], inner[2], inner[3]), fill=MUTED, width=1)
    ceiling_y = inner[3] - ceiling / max_value * (inner[3] - inner[1])
    draw.line((inner[0], ceiling_y, inner[2], ceiling_y), fill=GOLD, width=2)
    for fraction, label in ((0.25, "25%"), (0.5, "50%"), (0.75, "75%")):
        y = int(inner[3] - fraction * (inner[3] - inner[1]))
        draw.text((x0 + 12, y), label, font=FONTS[14][0], fill=MUTED, anchor="lm")

    def points_for(values):
        count = max(2, min(len(values), int((len(values) - 1) * max(progress, 0.01)) + 1))
        selected = values[:count]
        pts = []
        for i, value in enumerate(selected):
            px = inner[0] + i / max(1, len(values)-1) * (inner[2]-inner[0])
            py = inner[3] - value / max_value * (inner[3]-inner[1])
            pts.append((int(px), int(py)))
        return pts

    line(draw, points_for(baseline), ROSE, 4)
    line(draw, points_for(coordinated), TEAL, 4)
    draw.text((inner[0], y1-18), "00:00", font=FONTS[14][0], fill=MUTED, anchor="lm")
    draw.text((inner[0] + (inner[2]-inner[0]) * 18/24, y1-18), "18:00", font=FONTS[14][0], fill=MUTED, anchor="mm")
    draw.text((inner[2], y1-18), "24:00", font=FONTS[14][0], fill=MUTED, anchor="rm")


def diagram_card(draw, box, label, value, detail, accent=CYAN):
    rounded(draw, box, PANEL, 20, GRID, 1)
    draw.rounded_rectangle((box[0], box[1], box[0]+7, box[3]), radius=4, fill=accent)
    draw.text((box[0]+22, box[1]+22), label.upper(), font=FONTS[16][1], fill=MUTED)
    draw.text((box[0]+22, box[1]+57), value, font=FONTS[32][1], fill=WHITE)
    for i, row in enumerate(wrapped(draw, detail, FONTS[16][0], box[2]-box[0]-44)[:2]):
        draw.text((box[0]+22, box[1]+105+i*23), row, font=FONTS[16][0], fill=MUTED)


def draw_visual(draw, scene, data, progress):
    kind = scene["kind"]
    area = (70, 265, 1210, 548)
    apartment, campus = data["apartment"], data["campus"]
    if kind in ("peak", "curves"):
        draw_chart(draw, area, apartment["baseline"], apartment["coordinated"], apartment["limit"], progress,
                   max_value=120)
        draw.text((96, 287), "RESIDENTIAL APARTMENT · SEEDED RUN", font=FONTS[16][1], fill=WHITE)
        draw.text((96, 318), "Baseline", font=FONTS[16][1], fill=ROSE)
        draw.text((202, 318), "Coordinated", font=FONTS[16][1], fill=TEAL)
        draw.text((368, 318), "Configured ceiling", font=FONTS[16][1], fill=GOLD)
        if kind == "curves":
            diagram_card(draw, (850, 350, 1175, 422), "Baseline peak", "105.1 kW", "synthetic demand", ROSE)
            diagram_card(draw, (850, 438, 1175, 520), "Coordinated", "95.0 kW", "0.0 kWh unmet", TEAL)
    elif kind == "architecture":
        boxes = [(84, 352, 322, 477), (365, 352, 603, 477), (646, 352, 884, 477), (927, 352, 1165, 477)]
        content = [("SITE PROFILE", "Building demand", CYAN), ("EV REQUESTS", "Windows + energy", GOLD),
                   ("SCHEDULER", "OR-Tools CP-SAT", TEAL), ("RESULTS", "Plan + comparison", ROSE)]
        for box, (label, value, accent) in zip(boxes, content):
            rounded(draw, box, PANEL, 18, accent, 2)
            centered(draw, (box[0]+12, box[1]+20, box[2]-12, box[1]+61), label, FONTS[16][1], accent)
            centered(draw, (box[0]+12, box[1]+62, box[2]-12, box[3]-15), value, FONTS[20][1], WHITE)
        for x in (339, 620, 901):
            draw.line((x, 414, x+17, 414), fill=MUTED, width=3)
            draw.polygon([(x+17,407),(x+28,414),(x+17,421)], fill=MUTED)
        draw.text((95, 300), "Inputs are explicit. Results stay inspectable.", font=FONTS[24][1], fill=WHITE)
    elif kind == "sites":
        diagram_card(draw, (90, 335, 590, 520), "Residential Apartment", "95 kW ceiling", "Bhubaneswar · six synthetic EVs", CYAN)
        diagram_card(draw, (690, 335, 1190, 520), "IT Park Campus", "210 kW ceiling", "Bhubaneswar · six synthetic EVs", TEAL)
        for i, role in enumerate(("EV Owner", "Charging Operator", "Facility Manager", "Organization Admin", "Platform Admin")):
            w=205; x=85+i*222
            rounded(draw, (x, 287, x+w, 324), PANEL2, 13, GRID, 1)
            centered(draw, (x+4, 291, x+w-4, 320), role, FONTS[14][1], MUTED)
    elif kind in ("fleet", "constraints"):
        if kind == "fleet":
            categories = [("5", "ELECTRIC CARS", CYAN), ("5", "TWO-WHEELERS", GOLD), ("2", "THREE-WHEELERS", TEAL)]
            for i, (count, label, accent) in enumerate(categories):
                x=100+i*380
                rounded(draw, (x, 320, x+330, 465), PANEL, 20, GRID, 1)
                centered(draw, (x+8, 326, x+322, 393), count, FONTS[54][1], accent)
                centered(draw, (x+8, 406, x+322, 450), label, FONTS[18][1], WHITE)
            draw.text((110, 494), "Each request has an arrival, departure, energy target, power limit and priority.", font=FONTS[20][0], fill=MUTED)
        else:
            columns = ["AVAILABLE WINDOW", "POWER LIMIT", "ENERGY TARGET", "PRIORITY"]
            values = ["16:00–24:00", "1.2–11 kW", "per vehicle", "weighted"]
            for i, (label, value) in enumerate(zip(columns, values)):
                x=80+i*285
                rounded(draw, (x, 344, x+258, 445), PANEL, 16, GRID, 1)
                centered(draw, (x+8, 358, x+250, 386), label, FONTS[14][1], MUTED)
                centered(draw, (x+8, 401, x+250, 432), value, FONTS[20][1], WHITE)
            for i in range(8):
                x=94+i*130
                draw.rounded_rectangle((x, 472, x+92, 493), radius=7, fill=CYAN if i%3==0 else PANEL2)
                draw.text((x+46, 509), f"{16+i}:00", font=FONTS[14][0], fill=MUTED, anchor="mm")
            draw.text((84, 300), "The model allocates feasible energy across the request window.", font=FONTS[22][1], fill=WHITE)
    elif kind == "run":
        diagram_card(draw, (88, 332, 420, 515), "Demo role", "EV Owner", "read-only starting role", CYAN)
        diagram_card(draw, (474, 332, 806, 515), "Choose a scenario", "Evening peak", "prepared synthetic requests", GOLD)
        diagram_card(draw, (860, 332, 1192, 515), "Run result", "OPTIMAL", "saved inside demo tenant", TEAL)
        draw.line((420, 423, 468, 423), fill=MUTED, width=4)
        draw.polygon([(468,415),(482,423),(468,431)], fill=MUTED)
        draw.line((806, 423, 854, 423), fill=MUTED, width=4)
        draw.polygon([(854,415),(868,423),(854,431)], fill=MUTED)
    elif kind == "analytics":
        profile = apartment["profile"]
        draw_chart(draw, (75, 293, 860, 542), profile, [apartment["limit"]]*len(profile), apartment["limit"], progress, max_value=115)
        diagram_card(draw, (900, 325, 1196, 402), "Building peak", "82 kW", "synthetic profile", CYAN)
        diagram_card(draw, (900, 420, 1196, 508), "Headroom", "13 kW", "site setting: 95 kW", GOLD)
    elif kind == "campus":
        draw_chart(draw, (75, 293, 860, 542), campus["baseline"], campus["coordinated"], campus["limit"], progress, max_value=230)
        diagram_card(draw, (900, 325, 1196, 402), "Baseline peak", "202.9 kW", "campus evening run", ROSE)
        diagram_card(draw, (900, 420, 1196, 508), "Over ceiling", "4 slots", "in this scenario", GOLD)
    elif kind == "finish":
        tiles = [("COMPARE", "Saved runs", CYAN), ("ASK", "Data-backed guide", TEAL), ("NOTICE", "In-app messages", GOLD), ("DISCOVER", "Stations unavailable", ROSE)]
        for i, (label, value, accent) in enumerate(tiles):
            x=82+i*285
            rounded(draw, (x, 337, x+260, 465), PANEL, 18, accent, 2)
            centered(draw, (x+8, 355, x+252, 392), label, FONTS[14][1], accent)
            centered(draw, (x+8, 406, x+252, 444), value, FONTS[18][1], WHITE)
        draw.text((95, 498), "Software simulation · no physical charger control · not an electrical safety system", font=FONTS[18][1], fill=MUTED)


def render_frame(scene, data, scene_index, local_seconds, scene_duration, total_duration, elapsed):
    image = Image.new("RGB", (WIDTH, HEIGHT), INK)
    draw = ImageDraw.Draw(image)
    for x in range(0, WIDTH, 48):
        draw.line((x, 0, x, HEIGHT), fill=(14, 34, 51), width=1)
    for y in range(0, HEIGHT, 48):
        draw.line((0, y, WIDTH, y), fill=(14, 34, 51), width=1)
    draw.rectangle((0, 0, WIDTH, 9), fill=PANEL2)
    draw.rectangle((0, 0, int(WIDTH * elapsed / total_duration), 9), fill=CYAN)

    # Original MegaVolt wordmark treatment with a simple bolt accent.
    draw.polygon([(1155,42),(1173,42),(1161,63),(1177,63),(1146,94),(1156,70),(1142,70)], fill=CYAN)
    draw.text((1182, 58), "MegaVolt", font=FONTS[20][1], fill=WHITE, anchor="lm")
    draw.text((78, 61), f"CHAPTER {scene_index+1:02d}  /  10", font=FONTS[16][1], fill=CYAN)
    draw.text((1200, 105), "SYNTHETIC DEMO DATA", font=FONTS[14][1], fill=GOLD, anchor="ra")
    title_rows = wrapped(draw, scene["title"], FONTS[46][1], 1060)
    for i, row in enumerate(title_rows[:2]):
        draw.text((78, 113 + i*58), row, font=FONTS[46][1], fill=WHITE)

    progress = min(1.0, max(0.04, local_seconds / max(scene_duration, .01)))
    draw_visual(draw, scene, data, progress)

    caption = caption_for(scene, local_seconds)
    if caption:
        rounded(draw, (70, 572, 1210, 674), (8, 20, 32), 15, (45, 79, 100), 2)
        caption_rows = wrapped(draw, caption, FONTS[20][1], 1070)
        for i, row in enumerate(caption_rows[:3]):
            draw.text((95, 592+i*27), row, font=FONTS[20][1], fill=WHITE)
    draw.text((80, 695), "Illustrative software simulation · not live charger control", font=FONTS[14][0], fill=MUTED)
    return np.asarray(image, dtype=np.uint8)


async def synthesize(scene, index):
    output = WORK / f"voice-{index:02d}.mp3"
    boundary_path = WORK / f"voice-{index:02d}-boundaries.json"
    if output.exists():
        if boundary_path.exists():
            return output, json.loads(boundary_path.read_text(encoding="utf-8"))
        # Reuse a rendered narration file on retries and estimate word timing
        # from its measured duration; this does not send the script a second time.
        segment_wav = WORK / f"voice-{index:02d}-timing.wav"
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        subprocess.run([ffmpeg_exe, "-y", "-hide_banner", "-loglevel", "error", "-i", str(output),
                        "-ar", "24000", "-ac", "1", str(segment_wav)],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        with wave.open(str(segment_wav), "rb") as reader:
            total_seconds = reader.getnframes() / reader.getframerate()
        words = scene["narration"].split()
        weights = [max(1, len(word.strip(".,?!;:—–\"'()"))) + (1.3 if word.endswith((".", "?", "!")) else 0.25 if word.endswith((",", ";", ":")) else 0) for word in words]
        total_weight = sum(weights)
        boundaries = []
        cursor = 0.0
        for word, weight in zip(words, weights):
            span = total_seconds * weight / total_weight
            boundaries.append({"start": cursor, "end": cursor + span, "word": word})
            cursor += span
        boundary_path.write_text(json.dumps(boundaries), encoding="utf-8")
        return output, boundaries
    boundaries = []
    communication = edge_tts.Communicate(scene["narration"], voice=VOICE, rate="-4%", boundary="WordBoundary")
    with output.open("wb") as handle:
        async for chunk in communication.stream():
            if chunk["type"] == "audio":
                handle.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 10_000_000
                duration = chunk["duration"] / 10_000_000
                boundaries.append({"start": start, "end": start+duration, "word": chunk["text"]})
    if not boundaries:
        raise RuntimeError(f"Speech synthesis returned no caption timings for chapter {index+1}.")
    boundary_path.write_text(json.dumps(boundaries), encoding="utf-8")
    return output, boundaries


def caption_groups(boundaries):
    groups, words = [], []
    for event in boundaries:
        words.append(event)
        word = event["word"].strip()
        if len(words) >= 8 or word.endswith((".", "?", "!", ",", ";")) and len(words) >= 5:
            groups.append((words[0]["start"], event["end"], " ".join(item["word"] for item in words)))
            words = []
    if words:
        groups.append((words[0]["start"], words[-1]["end"], " ".join(item["word"] for item in words)))
    return groups


def ffmpeg(*args, input_bytes=None):
    exe = imageio_ffmpeg.get_ffmpeg_exe()
    return subprocess.run([exe, "-hide_banner", "-loglevel", "error", *map(str, args)],
                          input=input_bytes, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)


def webvtt_timestamp(seconds):
    ms = max(0, round(seconds * 1000))
    hours, ms = divmod(ms, 3_600_000)
    minutes, ms = divmod(ms, 60_000)
    secs, millis = divmod(ms, 1_000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d}.{millis:03d}"


async def main():
    WORK.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    data = load_seed()
    scenes = [{"title": title, "narration": text, "kind": kind} for title, text, kind in NARRATION]
    for i, scene in enumerate(scenes):
        _, boundaries = await synthesize(scene, i)
        scene["boundaries"] = boundaries
        scene["caption_groups"] = caption_groups(boundaries)

    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    wav_bytes, durations, vtt = bytearray(), [], ["WEBVTT", ""]
    wav_params = None
    for i, scene in enumerate(scenes):
        mp3 = WORK / f"voice-{i:02d}.mp3"
        segment_wav = WORK / f"voice-{i:02d}.wav"
        subprocess.run([ffmpeg_exe, "-y", "-hide_banner", "-loglevel", "error", "-i", str(mp3),
                        "-ar", "24000", "-ac", "1", str(segment_wav)],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        with wave.open(str(segment_wav), "rb") as reader:
            params = reader.getparams()
            pcm = reader.readframes(reader.getnframes())
        wav_params = params
        audio_seconds = len(pcm) / (params.framerate * params.sampwidth * params.nchannels)
        duration = max(27.0, audio_seconds + 2.5)
        scene["duration"] = duration
        scene["audio_seconds"] = audio_seconds
        durations.append(duration)
        scene_start = sum(durations[:-1])
        wav_bytes.extend(pcm)
        silence_frames = max(0, round((duration-audio_seconds) * params.framerate))
        wav_bytes.extend(b"\x00" * silence_frames * params.sampwidth * params.nchannels)
        for start, end, caption in scene["caption_groups"]:
            vtt.extend([f"{webvtt_timestamp(scene_start+start)} --> {webvtt_timestamp(scene_start+end)}", caption, ""])

    total_duration = sum(durations)
    audio_path = WORK / "narration.wav"
    with wave.open(str(audio_path), "wb") as writer:
        writer.setparams(wav_params)
        writer.writeframes(wav_bytes)

    poster = render_frame(scenes[0], data, 0, 0, durations[0], total_duration, 0)
    Image.fromarray(poster).save(PUBLIC / "megavolt-walkthrough-poster.jpg", quality=88, optimize=True)
    (PUBLIC / "megavolt-walkthrough.vtt").write_text("\n".join(vtt), encoding="utf-8")

    output_path = PUBLIC / "megavolt-walkthrough.mp4"
    process = subprocess.Popen([
        ffmpeg_exe, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
        "-i", str(audio_path), "-vf", "scale=960:540", "-c:v", "libx264", "-preset", "medium", "-crf", "38",
        "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "24k", "-movflags", "+faststart",
        "-shortest", str(output_path),
    ], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    elapsed = 0.0
    try:
        for scene_index, scene in enumerate(scenes):
            frame_count = math.ceil(scene["duration"] * FPS)
            for frame in range(frame_count):
                local_seconds = frame / FPS
                full_elapsed = elapsed + local_seconds
                frame_array = render_frame(scene, data, scene_index, local_seconds,
                                           scene["duration"], total_duration, full_elapsed)
                process.stdin.write(frame_array.tobytes())
            elapsed += scene["duration"]
            print(f"Rendered chapter {scene_index+1}/10: {scene['title']} ({scene['duration']:.1f}s)", flush=True)
    finally:
        process.stdin.close()
    error = process.stderr.read()
    code = process.wait()
    if code:
        raise RuntimeError(error.decode("utf-8", "replace"))
    manifest = {
        "video": str(output_path), "seconds": round(total_duration, 2),
        "voice": VOICE, "scenes": [{"title": s["title"], "duration_seconds": round(s["duration"], 2)} for s in scenes],
        "data_source": "fresh in-memory SQLite seed from backend/app/demo_seed.py",
    }
    (WORK / "render-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps(manifest, indent=2), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
