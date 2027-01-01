#!/usr/bin/env python3
"""Neue Version des Fitness-Cockpits setzen: python3 tools/fitness-release.py 1.1
Schreibt die Nummer in alle Dateien, damit das iPhone nie alte und neue Teile mischt."""
import json,re,sys,datetime,pathlib
v=sys.argv[1]; assert re.fullmatch(r'\d+\.\d+(\.\d+)?',v); d=pathlib.Path(__file__).resolve().parent.parent/'fitness'
for name in ['app.js','index.html','sw.js','lift.js']:
    p=d/name; s=p.read_text()
    s=re.sub(r"(\./(?:google|lift|app|style|ex)\.(?:js|css))\?v=[\d.]+",lambda m:m[1]+'?v='+v,s)
    s=re.sub(r"VERSION='[\d.]+'",f"VERSION='{v}'",s); s=re.sub(r"fitness-app-[\d.]+'",f"fitness-app-{v}'",s)
    p.write_text(s)
(d/'version.json').write_text(json.dumps({'version':v,'stand':datetime.date.today().isoformat()})+'\n')
