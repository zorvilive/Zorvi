# Source patch, applies only to a local copy of Zorvi's server.js.
# Public metadata route only; does not change private authenticated endpoints.
from pathlib import Path
import sys
file=Path(sys.argv[1]) if len(sys.argv)>1 else Path('server.js')
s=file.read_text()
original="app.get('/api/tv/catalog', asyncHandler(async (req, res) => {"
revised="""app.get('/api/tv/catalog', (req, res, next) => {
    // Safe for public catalog metadata; TV packaged apps have non-site origins.
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Vary', 'Origin');
    next();
  }, asyncHandler(async (req, res) => {"""
if revised in s:
 print('Already patched')
elif original in s:
 s=s.replace(original,revised,1);file.write_text(s);print('Public TV catalog CORS patched:',file)
else:
 raise SystemExit('Expected TV catalog route not found. File not modified.')
