# Reads a World of Warcraft client's hotfix cache (Cache/ADB/<locale>/DBCache.bin) with WoWDBDefs' table layouts.
#   from dbcache import load;  t = load(cache, defs, build, ['ItemSparse', ...]) -> {table: {id: {field: value}}}
import json, os, re, struct

def layout(defs, table, build):
    text = open(os.path.join(defs, 'definitions', table + '.dbd'), encoding='utf8').read()
    blocks = re.split(r'\n\s*\n', text.strip())
    cols = {}
    for line in blocks[0].splitlines()[1:]:
        m = re.match(r'(\w+)(?:<[^>]*>)?\s+(\w+)\??', line.strip())
        if m: cols[m.group(2)] = m.group(1)
    want = build
    for b in blocks[1:]:
        lines = b.splitlines()
        builds = set()
        for l in lines:
            if l.startswith('BUILD '):
                for part in l[6:].split(','):
                    part = part.strip()
                    if '-' in part:
                        lo, hi = part.split('-'); builds.add((lo, hi))
                    else: builds.add(part)
        ok = want in builds or any(isinstance(x, tuple) and vkey(x[0]) <= vkey(want) <= vkey(x[1]) for x in builds)
        if not ok: continue
        fields = []
        for l in lines:
            if l.startswith(('BUILD', 'LAYOUT', 'COMMENT')) or not l.strip(): continue
            m = re.match(r'(?:\$([^$]*)\$)?(\w+)(?:<(u?)(\d+)>)?(?:\[(\d+)\])?', l.strip())
            ann = (m.group(1) or '').split(',')
            fields.append(dict(name=m.group(2), ann=ann, unsigned=bool(m.group(3)), bits=int(m.group(4) or 0), n=int(m.group(5) or 1), type=cols.get(m.group(2), 'int')))
        return fields
    raise KeyError('%s has no layout for %s' % (table, build))

def vkey(v): return tuple(int(x) for x in v.split('.'))

def record(fields, data, rec_id):
    out = {}; pos = 0; tail = []
    def one(f):
        nonlocal pos
        t = f['type']
        if t in ('string', 'locstring'):
            end = data.index(b'\0', pos); s = data[pos:end].decode('utf8', 'replace'); pos = end + 1; return s
        if t == 'float':
            v = struct.unpack_from('<f', data, pos)[0]; pos += 4; return round(v, 5)
        size = (f['bits'] or 32) // 8
        fmt = {1: 'b', 2: 'h', 4: 'i', 8: 'q'}[size]
        if f['unsigned']: fmt = fmt.upper()
        v = struct.unpack_from('<' + fmt, data, pos)[0]; pos += size; return v
    for f in fields:
        if 'noninline' in f['ann']:
            if 'id' in f['ann']: out[f['name']] = rec_id
            else: tail.append(f)
            continue
        vals = [one(f) for _ in range(f['n'])]
        out[f['name']] = vals[0] if f['n'] == 1 else vals
    for f in tail:  # a relation kept outside the record: four bytes after it
        if pos + 4 <= len(data):
            out[f['name']] = struct.unpack_from('<i', data, pos)[0]; pos += 4
    out['_left'] = len(data) - pos
    out.setdefault('ID', rec_id)
    return out

def load(cache, defs, tables):
    b = open(cache, 'rb').read()
    magic, version, build = struct.unpack_from('<4sII', b, 0)
    assert magic == b'XFTH' and version == 9, (magic, version)
    man = json.load(open(os.path.join(defs, 'manifest.json')))
    names = {int(m['tableHash'], 16): m['tableName'] for m in man if m.get('tableHash')}
    full = None
    raw = {t: {} for t in tables}
    pos = 44
    while pos < len(b):
        _, region, push, unique, table, rec, size, status = struct.unpack_from('<4sIiIIIIB', b, pos)
        t = names.get(table)
        if t in raw:
            prev = raw[t].get(rec)
            if prev is None or push >= prev[0]: raw[t][rec] = (push, status, b[pos + 32:pos + 32 + size])
        pos += 32 + size
    out = {'_build': build}
    for t in tables:
        want = None
        # the client's build as WoWDBDefs writes it: find the one build of this number
        text = open(os.path.join(defs, 'definitions', t + '.dbd'), encoding='utf8').read()
        m = re.search(r'\b(\d+\.\d+\.\d+\.%d)\b' % build, text)
        if not m: raise KeyError('%s: build %d not in WoWDBDefs' % (t, build))
        fields = layout(defs, t, m.group(1))
        rows = {}; bad = 0
        for rec, (push, status, data) in raw[t].items():
            if status != 1 or not data: continue  # 2: the row is deleted, 3/4: not valid
            try:
                r = record(fields, data, rec)
                if r['_left']: bad += 1
                r['_push'] = push
                rows[rec] = r
            except Exception:
                bad += 1
        out[t] = rows
        out.setdefault('_bad', {})[t] = bad
    return out
