#!/usr/bin/env python3
"""Summarize harness JSON output (stdin or file)."""
import json, sys
txt = open(sys.argv[1]).read()
rows = json.loads(txt[txt.index('\n[') + 1:] if not txt.lstrip().startswith('[') else txt)
for r in rows:
    print(f"\n## {r['file']} ref={r['refBpm']} dur={r['duration']} agreeF={r.get('agreeF')}")
    for m in ('custom', 'essentia', 'essentia-degara'):
        o = r.get(m)
        if not o: continue
        if 'error' in o: print(f" {m} ERROR {o['error'][:300]}"); continue
        print(f" {m:9s} bpm={o['bpm']} {o['octave']} beats={o['nBeats']} first={o['firstBeat']} phase={o['phase']} ms={o['ms']} F={o.get('f')} err={o.get('meanErrMs')} dbF={o.get('downbeatF')}")
        print('    ', o['segments']); print('     phrases', o.get('phrases'))
    if 'truthSections' in r.get('custom', {}): print('   truth', r['custom']['truthSections'])
