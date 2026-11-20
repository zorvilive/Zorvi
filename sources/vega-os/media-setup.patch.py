#!/usr/bin/env python3
"""Apply official Vega W3C media setup to an SDK-generated native project.
Run inside project root. Does not override existing SDK dependencies or manifest sections.
"""
import json
from pathlib import Path
p=Path('package.json')
data=json.loads(p.read_text())
data.setdefault('dependencies',{})['@amazon-devices/react-native-w3cmedia']='~2.1.80'
p.write_text(json.dumps(data,indent=2)+'\n')
manifest=Path('manifest.toml')
if not manifest.exists():raise SystemExit('SDK project missing manifest.toml')
s=manifest.read_text()
if '[wants]' not in s:
 s+='\n[wants]\n'
for service in ['com.amazon.mediametrics.service','com.amazon.mediabuffer.service','com.amazon.mediatransform.service','com.amazon.audio.stream','com.amazon.audio.control','com.amazon.media.server','com.amazon.media.playersession.service']:
 if '"'+service+'"' not in s:
  s+='[[wants.service]]\nid = "'+service+'"\n'
manifest.write_text(s)
print('W3C media dependencies and service permissions updated. Check SDK release notes and npm install before building.')
