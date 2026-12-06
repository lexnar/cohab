"""Turns a Tankside export (JSON files per document) into one SQL file for CoHab.

Usage: python3 scripts/tankside-import.py EXPORT_DIR PHOTOS_JSON > supabase/migrations/0004_tankside_import.sql
The SQL finds the first home in the database and brings everything into it.
"""
import glob, json, os, sys, datetime

exp, photos_path = sys.argv[1], sys.argv[2]
photos = json.load(open(photos_path))
def load(coll):
    out = []
    for f in sorted(glob.glob(os.path.join(exp, coll, "*.json"))):
        d = json.load(open(f)); d = d.get("data", d)
        d["_id"] = os.path.basename(f)[:-5]
        out.append(d)
    return out

pets, tanks, log, measures = load("pets"), load("tanks"), load("log"), load("measures")

def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return repr(v)
    if isinstance(v, (dict, list)): return q(json.dumps(v, ensure_ascii=False)) + "::jsonb"
    return "'" + str(v).replace("'", "''") + "'"
def arr(xs): return "array[" + ",".join(q(x) for x in xs) + "]::text[]" if xs else "'{}'::text[]"
def ts(ms): return q(datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).isoformat()) + "::timestamptz"

FREQ = {"twice": (1, True), "daily": (1, False), "weekly": (7, False), "monthly": (30, False), "q12w": (84, False), "asneeded": (None, False)}
CREDITS = {1: 1, 2: 2, 3: 4, 4: 8}

L = []
w = L.append
w("-- CoHab: everything from Tankside. Run once, after 0003_pets_tanks.sql.")
w("-- Brings in pets (with photos), their meals and meds as must-dos, tanks with their care,")
w("-- the history, and Prophet's growth chart, into your home.")
w("do $$")
w("declare h uuid; alex uuid; c uuid;")
w("begin")
w("  select id, created_by into h, alex from public.homes order by created_at limit 1;")
w("  if h is null then raise exception 'Set up your home in CoHab first, then run this.'; end if;")
w("  if exists (select 1 from public.pets where home_id = h and slug = 'prophet') then raise exception 'Tankside is already imported.'; end if;")
w("  -- The general starter chores are replaced by the real ones below.")
w("  update public.chores set archived = true where home_id = h and name in ('Feed the cats', 'Feed the dogs', 'Feed the tanks', 'Tank water changes');")

# Pets
for p in sorted(pets, key=lambda x: x.get("order", 0)):
    extra = {k: p[k] for k in ("siblings", "colors", "sex", "relations") if k in p}
    w(f"  insert into public.pets (home_id, slug, name, species, born, notes, spot, bowl, photo, extra, position) values (h, {q(p['_id'])}, {q(p['name'])}, {q(p.get('species', 'Pet'))}, {q(p.get('born'))}, {q(p.get('notes', ''))}, {q(p.get('spot', ''))}, {q(p.get('bowl', ''))}, {q(photos.get(p['_id']))}, {q(extra)}, {p.get('order', 0)});")

# Pet tasks
for p in pets:
    for t in p.get("tasks", []):
        every, twice = FREQ.get(t.get("freq"), (None, False))
        details = {k: t[k] for k in ("amount", "where", "note", "color", "icon", "finish", "exp", "size", "shape", "kind") if t.get(k) not in (None, "")}
        details["task"] = t["id"]; details["freq"] = t.get("freq")
        w(f"  insert into public.chores (home_id, pet_id, name, kind, every_days, twice, level, details) values (h, (select id from public.pets where home_id = h and slug = {q(p['_id'])}), {q(t['label'])}, 'obligation', {q(every)}, {q(twice)}, 1, {q(details)});")

# Tanks
areas = []
for t in sorted(tanks, key=lambda x: x.get("order", 0)):
    if t.get("room") and t["room"] not in areas: areas.append(t["room"])
    w(f"  insert into public.tanks (home_id, slug, name, area, gallons, length_in, height_in, shape, level, stand, stock, notes, position) values (h, {q(t['_id'])}, {q(t['name'])}, {q(t.get('room', ''))}, {q(t.get('gallons'))}, {q(t.get('L'))}, {q(t.get('H'))}, {q(t.get('shape', 'rect'))}, {t.get('level', 0)}, {q(t.get('stand', ''))}, {arr(t.get('stock', []))}, {q(t.get('notes', ''))}, {t.get('order', 0)});")
    g = t.get("gallons") or 0
    lvl = 2 if g <= 5 else 3 if g <= 20 else 4
    tid = f"(select id from public.tanks where home_id = h and slug = {q(t['_id'])})"
    w(f"  insert into public.chores (home_id, tank_id, name, kind, every_days, level, details) values (h, {tid}, {q('Water change · ' + t['name'])}, 'chore', {t.get('wcEveryD', 7)}, {lvl}, {q({'action': 'wc'})});")
    w(f"  insert into public.chores (home_id, tank_id, name, kind, every_days, level, details) values (h, {tid}, {q('Clean the filter · ' + t['name'])}, 'chore', null, 3, {q({'action': 'filter'})});")
    w(f"  insert into public.chores (home_id, tank_id, name, kind, every_days, level, details) values (h, {tid}, {q('Trim plants · ' + t['name'])}, 'chore', null, 2, {q({'action': 'trim'})});")
# One feeding must-do per room of tanks, so the home screen doesn't list ten of them.
for a in areas:
    w(f"  insert into public.chores (home_id, name, kind, every_days, level, details) values (h, {q('Feed the ' + a.lower() + ' tanks')}, 'obligation', 1, 1, {q({'action': 'fed', 'area': a})});")

# History: the log plus each item's "last done", without duplicates.
events = {}
def add(chore_sql, at, by, slot, credits):
    key = (chore_sql, slot, round(at / 60000))
    events.setdefault(key, (chore_sql, at, by, slot, credits))
pet_by_id = {p["_id"]: p for p in pets}
tank_by_id = {t["_id"]: t for t in tanks}
def pet_chore(pid, key):
    task, _, slot = key.partition(":")
    p = pet_by_id.get(pid)
    if not p: return None, None
    t = next((x for x in p.get("tasks", []) if x["id"] == task), None)
    if not t: return None, None
    return f"(select id from public.chores where home_id = h and pet_id = (select id from public.pets where home_id = h and slug = {q(pid)}) and details->>'task' = {q(task)} and not archived)", (slot or None)
def tank_chore(tid, action):
    t = tank_by_id.get(tid)
    if not t: return None, 0
    if action == "fed":
        return f"(select id from public.chores where home_id = h and details->>'area' = {q(t.get('room', ''))} and details->>'action' = 'fed')", 1
    g = t.get("gallons") or 0
    lvl = {"wc": 2 if g <= 5 else 3 if g <= 20 else 4, "filter": 3, "trim": 2}.get(action)
    if not lvl: return None, 0
    return f"(select id from public.chores where home_id = h and tank_id = (select id from public.tanks where home_id = h and slug = {q(tid)}) and details->>'action' = {q(action)})", CREDITS[lvl]
for e in log:
    if not e.get("at"): continue
    if e.get("kind") == "pet":
        c, slot = pet_chore(e.get("ref"), e.get("key", ""))
        if c: add(c, e["at"], e.get("by", ""), slot, 1)
    elif e.get("kind") == "tank":
        c, cr = tank_chore(e.get("ref"), e.get("action") or e.get("key"))
        if c: add(c, e["at"], e.get("by", ""), None, cr)
for p in pets:
    for key, v in (p.get("last") or {}).items():
        if v and v.get("at"):
            c, slot = pet_chore(p["_id"], key)
            if c: add(c, v["at"], v.get("by", ""), slot, 1)
for t in tanks:
    for key, v in (t.get("last") or {}).items():
        if v and v.get("at"):
            c, cr = tank_chore(t["_id"], key)
            if c: add(c, v["at"], v.get("by", ""), None, cr)
for chore_sql, at, by, slot, credits in sorted(events.values(), key=lambda x: x[1]):
    who = "alex" if by == "Alex" else "null"
    w(f"  insert into public.completions (home_id, chore_id, user_id, by_name, credits, slot, done_at) select h, {chore_sql}, {who}, {q(by)}, {credits}, {q(slot)}, {ts(at)} where {chore_sql} is not null;")

# Growth chart
for m in sorted(measures, key=lambda x: (x.get("date", ""), x.get("dog", ""))):
    if not m.get("date"): continue
    litter = m.get("litter") or "prophet"
    w(f"  insert into public.measures (home_id, pet_id, dog, date, kg, inches, note, orig) values (h, (select id from public.pets where home_id = h and slug = {q(litter)}), {q(m.get('dog', ''))}, {q(m['date'])}, {q(m.get('kg'))}, {q(m.get('inches'))}, {q(m.get('note', ''))}, {q(m.get('orig', ''))});")

w("end $$;")
print("\n".join(L))
