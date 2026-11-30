'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const server=fs.readFileSync(require.resolve('../server.js'),'utf8');
const page=fs.readFileSync(require.resolve('../zorvi-auth.html'),'utf8');
const client=fs.readFileSync(require.resolve('../assets/zorvi-auth.js'),'utf8');

test('login defaults to a persistent session for members',()=>{
  assert.match(page,/<input id="stayLoggedIn" type="checkbox" name="stayLoggedIn" checked>/);
  assert.match(client,/body\.stayLoggedIn = stayLoggedIn\.checked/);
  assert.match(server,/const sessionAge = 30 \* 24 \* 60 \* 60 \* 1000/);
});

test('session persistence choice is stored and active persistent sessions renew safely',()=>{
  assert.match(server,/ALTER TABLE sessions ADD COLUMN IF NOT EXISTS persistent BOOLEAN NOT NULL DEFAULT TRUE/);
  assert.match(server,/INSERT INTO sessions\(token_hash,user_id,expires_at,persistent\) VALUES \(\$1,\$2,\$3,\$4\)/);
  assert.match(server,/session\.persistent === true/);
  assert.match(server,/UPDATE sessions SET expires_at=\$2 WHERE token_hash=\$1 AND expires_at>\$3 RETURNING expires_at/);
  assert.match(server,/maxAge: sessionAge/);
});

test('unchecked session-only login is not silently converted into a persistent login',()=>{
  assert.match(server,/\[digest\(token\), userId, Date\.now\(\) \+ sessionAge, persistent\]/);
  assert.match(server,/session\.persistent === true/);
  assert.match(server,/if \(persistent\) options\.maxAge = sessionAge/);
});
