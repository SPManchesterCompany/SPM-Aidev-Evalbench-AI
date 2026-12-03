#!/usr/bin/env python3
"""Renders a PNG of every console view of EvalBench at desktop 1440x900
into ../screenshots/. The drawings replicate the console's real design
system (web/styles.css): deep navy #0A2540 header, cyan #22D3EE accent,
#EEF4F8 page background — with the showcase team's seeded data
(SignalWorks AI, Ancoats, Manchester) and its real seeded evaluation
results from preview/shot-config.json."""
import json, os
from PIL import Image, ImageDraw, ImageFont
W, H = 1440, 900
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "screenshots")
os.makedirs(OUT, exist_ok=True)
CFG = json.loads(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "shot-config.json")).read())
def hx(h): h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
BRAND = hx(CFG["header"]); ACCENT = hx(CFG["accent"]); BG = hx(CFG["bg"])
WHITE = (255, 255, 255); INK = (18, 40, 61); MUTED = (91, 113, 134); LINE = (207, 221, 232)
BAD = (185, 28, 28); WARN = (180, 83, 9); GOOD = (4, 120, 87); CYAN_INK = (8, 51, 68)
FD = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"; FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FM = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"; FMB = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
def F(s, b=False, mono=False):
    return ImageFont.truetype((FMB if b else FM) if mono else (FB if b else FD), int(s))
def wrap(d, t, f, mw):
    ws, lines, cur = str(t).split(), [], ""
    for w in ws:
        tt = (cur + " " + w).strip()
        if d.textlength(tt, font=f) <= mw: cur = tt
        elif cur: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines
NAV = ["Dashboard", "Eval Sets", "Configurations", "Runs", "Compare", "Comparisons", "Reports", "Help"]
class Page:
    def __init__(self, title, active=""):
        self.img = Image.new("RGB", (W, H), BG); self.d = ImageDraw.Draw(self.img)
        d = self.d
        d.rectangle([0, 0, W, 64], fill=BRAND)
        d.text((28, 20), CFG["name"] + "_", font=F(20, True, mono=True), fill=WHITE)
        x = 268
        for n in NAV:
            col = ACCENT if n == active else (219, 231, 243)
            d.text((x, 25), n, font=F(12.5, n == active), fill=col); x += d.textlength(n, font=F(12.5)) + 18
        d.text((W - 250, 24), CFG["owner"] + " · " + CFG["business"], font=F(11.5), fill=WHITE)
        d.rectangle([0, 64, W, 96], fill=ACCENT)
        d.text((W // 2, 72), CFG["name"] + " — " + CFG["tagline"].lower() + " · accuracy · per-label F1 · confusion matrix · regression verdicts",
               font=F(12, True, mono=True), fill=CYAN_INK, anchor="ma")
        self.y = 128
        d.text((40, self.y), title, font=F(27, True), fill=INK); self.y += 48
    def save(self, name): self.img.save(os.path.join(OUT, name)); print("wrote", name)
    def card(self, x, y, w, h, fill=WHITE):
        self.d.rounded_rectangle([x, y, x + w, y + h], 14, fill=fill, outline=LINE, width=1)
    def text(self, x, y, s, size=14, bold=False, color=INK, mono=False):
        self.d.text((x, y), str(s), font=F(size, bold, mono), fill=color)
    def para(self, x, y, s, size=13, color=MUTED, maxw=520, lh=19):
        for ln in wrap(self.d, s, F(size), maxw): self.d.text((x, y), ln, font=F(size), fill=color); y += lh
        return y
    def pill(self, x, y, label, kind=None):
        fill = {"good": (236, 253, 245), "bad": (254, 242, 242), "warn": (255, 251, 235)}.get(kind, (224, 247, 253))
        fg = {"good": GOOD, "bad": BAD, "warn": WARN}.get(kind, BRAND)
        w = self.d.textlength(label, font=F(11, True, mono=True)) + 20
        self.d.rounded_rectangle([x, y, x + w, y + 24], 12, fill=fill, outline=LINE)
        self.d.text((x + 10, y + 5), label, font=F(11, True, mono=True), fill=fg); return x + w + 8
    def btn(self, x, y, label, accent=False, w=None):
        w = w or (self.d.textlength(label, font=F(13.5, True)) + 34)
        self.d.rounded_rectangle([x, y, x + w, y + 38], 10, fill=ACCENT if accent else BRAND)
        self.d.text((x + w / 2, y + 10), label, font=F(13.5, True), fill=CYAN_INK if accent else WHITE, anchor="ma")
        return x + w + 10
    def field(self, x, y, label, value, w=560):
        self.text(x, y, label.upper(), 11, True, MUTED)
        self.d.rounded_rectangle([x, y + 20, x + w, y + 58], 9, outline=LINE)
        self.text(x + 12, y + 30, value, 13)
        return y + 74
    def table(self, x, y, cols, rows, widths, mono_cols=()):
        d = self.d; cx = x
        for h, wd in zip(cols, widths): d.text((cx, y), h.upper(), font=F(11, True), fill=MUTED); cx += wd
        y += 24; d.line([x, y, x + sum(widths), y], fill=BRAND, width=2); y += 10
        for row in rows:
            cx = x; lines = 1
            for ci, (v, wd) in enumerate(zip(row, widths)):
                f = F(12.5, mono=ci in mono_cols)
                ls = wrap(d, str(v), f, wd - 12); lines = max(lines, len(ls))
                for j, ln in enumerate(ls): d.text((cx, y + j * 17), ln, font=f, fill=INK)
                cx += wd
            y += 17 * lines + 13; d.line([x, y - 6, x + sum(widths), y - 6], fill=LINE, width=1)
        return y

def dashboard():
    p = Page(CFG["business"], "Dashboard"); s = CFG["stats"]; b = CFG["bestRun"]
    p.card(40, p.y, 1360, 150, fill=BRAND)
    p.text(64, p.y + 16, CFG["business"], 23, True, WHITE)
    p.text(64, p.y + 52, "Evaluation workspace · " + CFG["location"] + " — best run so far:", 13, False, (203, 213, 225))
    p.text(64, p.y + 82, b["macroF1"], 34, True, ACCENT, mono=True)
    p.text(330, p.y + 96, "macro-F1 · " + b["name"] + " · accuracy " + b["accuracy"], 12.5, False, (203, 213, 225), mono=True)
    y = p.y + 174; x = 40
    for v, l in [(str(s["sets"]), "Evaluation sets"), (str(s["cases"]), "Labelled cases"), (str(s["runs"]), "Runs executed"),
                 (str(s["comparisons"]), "Comparisons"), ("0", "Regressions caught")]:
        p.card(x, y, 248, 104); p.text(x + 18, y + 14, v, 28, True, BRAND, mono=True); p.text(x + 18, y + 58, l, 13, False, MUTED); x += 266
    y += 128; p.text(40, y, "Recent runs", 19, True); y += 38
    p.card(40, y, 1360, 210)
    p.table(64, y + 18, ["Run", "Cases", "Correct", "Accuracy", "Macro-F1"],
            [list(r) for r in CFG["runs"]], [560, 140, 140, 180, 180], mono_cols=(1, 2, 3, 4))
    y += 238; p.text(40, y, "Latest comparison", 19, True); y += 38
    c = CFG["comparison"]
    x = p.pill(40, y, "verdict: " + c["verdict"], kind="warn")
    x = p.pill(x, y, "macro-F1 delta " + c["macroDelta"]); x = p.pill(x, y, "fixed " + str(c["fixed"]))
    p.pill(x, y, "broken " + str(c["broken"]))
    return p
def eval_sets():
    p = Page("Evaluation Sets", "Eval Sets")
    p.para(40, p.y, "Labelled sets are the ground truth every run is scored against. Labels, cases and expected outputs live with the set, so a metric can always be traced back to the case that produced it.", 13, MUTED, 1200); p.y += 26
    p.card(40, p.y, 1360, 190)
    p.table(64, p.y + 18, ["Set", "Labels", "Cases", "Runs"],
            [[r[0], r[1], r[2], r[3]] for r in CFG["sets"]], [520, 430, 120, 120], mono_cols=(2, 3))
    y = p.y + 216; p.text(40, y, "New evaluation set", 19, True); y += 36
    p.card(40, y, 1360, 260)
    y2 = p.field(64, y + 16, "Name", "e.g. Ticket Intent — Support Tickets"); y2 = p.field(64, y2, "Labels (comma separated)", "billing, technical, account")
    p.btn(64, y2 + 4, "Create set", accent=True)
    return p
def set_detail():
    p = Page("Ticket Intent — Support Tickets", "Eval Sets")
    p.para(40, p.y, "Ticket intent classification for a Manchester SaaS helpdesk. First 8 of 20 labelled cases shown; every case carries the label the run is scored against.", 13, MUTED, 1200); p.y += 8
    x = 40
    for lab in ["billing", "technical", "account"]: x = p.pill(x, p.y, lab)
    y = p.y + 42
    p.card(40, y, 1360, 430)
    p.table(64, y + 18, ["Ref", "Case text", "Expected label"],
            [list(r) for r in CFG["ticketCases"]], [130, 760, 220], mono_cols=(0,))
    return p
def configs():
    p = Page("Configurations", "Configurations")
    p.para(40, p.y, "A configuration is the thing under test: a prompt version or a local classifier variant. Runs pin a configuration to a set so results stay comparable over time.", 13, MUTED, 1200); p.y += 26
    p.card(40, p.y, 1360, 300)
    p.table(64, p.y + 18, ["Configuration", "Kind", "Variant", "Description"],
            [list(r) for r in CFG["configs"]], [300, 170, 170, 580], mono_cols=(2,))
    return p
def runs():
    p = Page("Runs", "Runs")
    p.para(40, p.y, "Every run stores one predicted label per case plus its headline metrics, so any later comparison can rebuild the full per-case picture.", 13, MUTED, 1200); p.y += 26
    p.card(40, p.y, 1360, 210)
    p.table(64, p.y + 18, ["Run", "Cases", "Correct", "Accuracy", "Macro-F1"],
            [list(r) for r in CFG["runs"]], [560, 140, 140, 180, 180], mono_cols=(1, 2, 3, 4))
    y = p.y + 236; p.text(40, y, "Execute a run", 19, True); y += 36
    p.card(40, y, 1360, 190)
    y2 = p.field(64, y + 16, "Evaluation set", "Ticket Intent — Support Tickets")
    p.btn(64, y2 + 4, "Run evaluation", accent=True)
    return p
def run_detail():
    p = Page("Prompt v1 — ticket intent", "Runs")
    p.text(40, p.y - 14, "Ticket Intent — Support Tickets · accuracy 0.85 · 17 of 20 cases correct", 12.5, False, MUTED, mono=True)
    x = 40; top = p.y + 14
    for v, l in [("0.85", "Accuracy (17/20)"), ("0.8498", "Macro-F1"), ("0.8492", "Macro precision"), ("0.8571", "Macro recall")]:
        p.card(x, top, 322, 104); p.text(x + 18, top + 14, v, 27, True, BRAND, mono=True); p.text(x + 18, top + 58, l, 12.5, False, MUTED); x += 340
    y = top + 128; p.text(40, y, "Per-label metrics", 19, True); y += 36
    p.card(40, y, 1360, 200)
    p.table(64, y + 18, ["Label", "TP", "FP", "FN", "Precision", "Recall", "F1"],
            [list(r) for r in CFG["perLabel"]], [220, 90, 90, 90, 200, 200, 200], mono_cols=(1, 2, 3, 4, 5, 6))
    y += 226; p.text(40, y, "Confusion matrix (rows = expected, columns = predicted)", 19, True); y += 36
    p.card(40, y, 700, 190)
    yy = y + 18
    p.text(200, yy, "billing", 11, True, MUTED); p.text(330, yy, "technical", 11, True, MUTED); p.text(470, yy, "account", 11, True, MUTED)
    yy += 28
    for i, lab in enumerate(CFG["matrixLabels"]):
        p.text(64, yy + 4, lab, 12.5, True)
        for j, v in enumerate(CFG["matrix"][i]):
            cx = 200 + j * 135
            if i == j: p.d.rounded_rectangle([cx - 8, yy - 4, cx + 60, yy + 26], 8, fill=(207, 250, 254))
            p.text(cx, yy, v, 14, i == j, BRAND, mono=True)
        yy += 42
    p.text(790, y + 24, "Billing is the weak label:", 14, True)
    p.para(790, y + 52, "P = 5/6 = 0.8333, R = 5/7 = 0.7143, F1 = 10/13 = 0.7692. Two billing tickets leak out — one to technical (TKT-03), one to account (TKT-07).", 12.5, MUTED, 560, 18)
    return p
def compare():
    p = Page("Compare Runs", "Compare"); c = CFG["comparison"]
    p.card(40, p.y, 1360, 300)
    p.para(64, p.y + 16, "Pick a baseline and a candidate run on the same set. EvalBench reports metric deltas, the per-case flips (fixed / broken / unchanged) and a verdict: regression when macro-F1 drops by more than 0.02, improvement when it rises by more than 0.02, otherwise stable.", 13, MUTED, 1250, 19)
    y2 = p.field(64, p.y + 92, "Baseline run", "Prompt v1 — ticket intent (macro-F1 0.8498)")
    y2 = p.field(64, y2, "Candidate run", "Prompt v2 — ticket intent (macro-F1 0.8492)")
    p.btn(64, y2 + 4, "Compare runs", accent=True)
    y = p.y + 326; p.text(40, y, "Seeded comparison result", 19, True); y += 38
    x = p.pill(40, y, "verdict: " + c["verdict"], kind="warn")
    x = p.pill(x, y, "macro-F1 delta " + c["macroDelta"]); x = p.pill(x, y, "accuracy delta " + c["accDelta"])
    x = p.pill(x, y, "fixed " + str(c["fixed"])); p.pill(x, y, "broken " + str(c["broken"]))
    return p
def comparisons():
    p = Page("Comparisons", "Comparisons"); c = CFG["comparison"]
    p.card(40, p.y, 1360, 130)
    p.table(64, p.y + 18, ["Verdict", "Accuracy delta", "Macro-F1 delta", "Fixed", "Broken", "Unchanged"],
            [[c["verdict"], c["accDelta"], c["macroDelta"], str(c["fixed"]), str(c["broken"]), str(c["unchanged"])]],
            [240, 220, 220, 140, 140, 160], mono_cols=(1, 2, 3, 4, 5))
    y = p.y + 156; p.text(40, y, "Per-case flips — Prompt v1 → Prompt v2", 19, True); y += 36
    p.card(40, y, 1360, 260)
    p.table(64, y + 18, ["Change", "Case", "Expected", "Baseline", "Candidate"],
            [list(r) for r in CFG["flips"]], [160, 140, 200, 220, 220], mono_cols=(1,))
    y += 286
    p.para(40, y, "Unchanged: 16 cases — 14 correct in both runs, 2 wrong in both (including TKT-07, predicted account by both prompts).", 12.5, MUTED, 1250)
    return p
def reports():
    p = Page("Reports", "Reports"); r = CFG["report"]
    p.card(40, p.y, 1360, 150)
    x = p.pill(64, p.y + 16, "verdict: stable", kind="warn")
    p.text(64, p.y + 50, r["title"], 16.5, True)
    p.para(64, p.y + 80, r["summary"], 13, MUTED, 1250, 19)
    y = p.y + 172
    cards = [("What a report contains", "The two run references with their accuracy and macro-F1, both metric deltas, the fixed / broken / unchanged counts and the verdict under the ±0.02 macro-F1 regression rule — everything a reviewer needs to approve or block a prompt change."),
             ("About the data", "EvalBench ships with seeded local datasets for a fictional Manchester AI team so every workflow runs offline. Predictions for the seeded prompt variants are fixed per case in the seed data, which is why every metric in this workspace reconciles by hand.")]
    for t, b in cards:
        p.card(40, y, 1240, 118); p.text(62, y + 14, t, 15.5, True); p.para(62, y + 44, b, 12.5, MUTED, 1180, 18); y += 132
    return p
def help_view():
    p = Page("Settings & Help", "Help")
    p.card(40, p.y, 1360, 190)
    p.text(64, p.y + 14, "Project", 15.5, True)
    y2 = p.field(64, p.y + 44, "Workspace name", CFG["business"] + " — Evaluation Workspace", w=760)
    p.text(64, y2, "Team: " + CFG["business"] + " · Location: " + CFG["location"], 12.5, False, MUTED, mono=True)
    y = p.y + 214
    cards = [("How the metrics work", "For each label: precision = TP / (TP + FP), recall = TP / (TP + FN), F1 = 2PR / (P + R), with 0 when a denominator is 0. Accuracy = correct / total. Macro scores are the unweighted mean across all labels in the set. Figures are rounded to 4 decimal places and every API response carries the TP/FP/FN counts behind them."),
             ("Regression rule", "A comparison is a regression when the candidate's macro-F1 falls by more than 0.02 against the baseline, an improvement when it rises by more than 0.02, and stable in between. Per-case flips separate cases the change fixed from cases it broke."),
             ("Production connections", "In a production engagement the same run interface connects to hosted model APIs — OpenAI, Anthropic, Google and Azure OpenAI — and imports labelled sets from the team's data platform. Those integrations are the documented backlog; nothing here claims a live hosted-model connection.")]
    for t, b in cards:
        p.card(40, y, 1240, 118); p.text(62, y + 14, t, 15.5, True); p.para(62, y + 44, b, 12.5, MUTED, 1180, 18); y += 132
    return p

dashboard().save("01-dashboard.png")
eval_sets().save("02-eval-sets.png")
set_detail().save("03-set-detail.png")
configs().save("04-configs.png")
runs().save("05-runs.png")
run_detail().save("06-run-detail.png")
compare().save("07-compare.png")
comparisons().save("08-comparisons.png")
reports().save("09-reports.png")
help_view().save("10-settings-help.png")
print("10 screenshots written")
