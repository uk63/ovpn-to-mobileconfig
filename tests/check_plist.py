"""Independently parse CLI-generated XML with the standard library (test only)."""
import json
import plistlib
import subprocess
import tempfile
import uuid
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
cases = json.loads((ROOT/'tests/golden.json').read_text(encoding='utf-8'))
with tempfile.TemporaryDirectory() as directory:
    for i, case in enumerate(cases):
        source = Path(directory)/'input.ovpn'
        output = Path(directory)/f'{i}.mobileconfig'
        source.write_bytes(case['text'].encode('utf-8'))
        o = case['options']
        cmd = ['node', str(ROOT/'cli.mjs'), str(source), '-o', str(output), '--name', o['name'], '--on-demand', o.get('mode','wifi')]
        for field in ('identifier','organization'):
            if field in o: cmd += ['--'+field,o[field]]
        for ssid in o.get('excluded',[]): cmd += ['--exclude-ssid',ssid]
        if o.get('legacy'): cmd.append('--legacy-vendor-marker')
        r = subprocess.run(cmd, capture_output=True)
        if case['expected'] is None:
            assert r.returncode and not output.exists(), i
            continue
        assert r.returncode == 0, (i,r.stderr)
        p = plistlib.loads(output.read_bytes()); vpn = p['PayloadContent'][0]
        assert uuid.UUID(p['PayloadUUID']).version == uuid.UUID(vpn['PayloadUUID']).version == 4
        if not o.get('identifier'):
            p['PayloadIdentifier']='normalized'; vpn['PayloadIdentifier']='normalized.vpn'
        p['PayloadUUID']='root';vpn['PayloadUUID']='vpn'
        assert p == case['expected'], i
        assert bool(r.stderr) == case['warning'], i
print(f'{len(cases)} CLI/plist regression cases passed')
