#!/usr/bin/env python3
"""Neue JARVIS-Version setzen: python3 tools/jarvis-release.py 1.3
Schreibt die Nummer in version.json, app.js und alle Datei-Verweise, damit das iPhone nie alte und neue Teile mischt."""
import json,re,sys,datetime,pathlib
v=sys.argv[1]; assert re.fullmatch(r'\d+\.\d+(\.\d+)?',v); d=pathlib.Path(__file__).resolve().parent.parent/'jarvis'
for name in ['app.js','energy.js','post.js','index.html']:
    p=d/name; s=p.read_text()
    s=re.sub(r"(\./(?:google|logic|energy|graphics|post|app|style)\.(?:js|css))(\?v=[\d.]+)?",lambda m:m[1]+'?v='+v,s)
    s=re.sub(r"const VERSION='[\d.]+'",f"const VERSION='{v}'",s)
    p.write_text(s)
(d/'version.json').write_text(json.dumps({'version':v,'stand':datetime.date.today().isoformat()})+'\n')
