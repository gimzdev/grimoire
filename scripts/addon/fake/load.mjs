// Starts a Lua VM (fengari) with the strict fake game (widget-api.lua, events.lua, game.lua) for the add-on's tests.
// boot() returns { run(code, name, args), get(expr) }: run loads a chunk (args: 'NS' pushes the global NS, anything
// else a string, as the game passes the add-on's name and table to each file), get returns a Lua expression as text.
//
// fengari is not one of the site's dependencies: install it next to the repo (npm install --no-save fengari) or point
// FENGARI at a copy.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
export const ADDON = path.resolve(here, '..', '..', '..', 'addon', 'GrimoireForever');

let fengari;
for (const p of [process.env.FENGARI, 'fengari', '/tmp/luap/node_modules/fengari', '/tmp/fengari/node_modules/fengari'].filter(Boolean)) {
  try {
    fengari = require(p);
    break;
  } catch {}
}
if (!fengari) {
  console.error('This test needs fengari: npm install --no-save fengari, or FENGARI=/path/to/fengari.');
  process.exit(2);
}
const { lua, lauxlib, lualib, to_luastring } = fengari;

export function boot() {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  function run(code, name, args = []) {
    if (lauxlib.luaL_loadbuffer(L, to_luastring(code), null, to_luastring(name)) !== lua.LUA_OK) throw new Error(lua.lua_tojsstring(L, -1));
    for (const a of args) {
      if (a === 'NS') lua.lua_getglobal(L, to_luastring('NS'));
      else lua.lua_pushstring(L, to_luastring(a));
    }
    if (lua.lua_pcall(L, args.length, 0, 0) !== lua.LUA_OK) throw new Error(`${name}: ${lua.lua_tojsstring(L, -1)}`);
  }
  function get(expr) {
    run(`__OUT = tostring(${expr})`, 'get');
    lua.lua_getglobal(L, to_luastring('__OUT'));
    const s = lua.lua_tojsstring(L, -1);
    lua.lua_pop(L, 1);
    return s;
  }
  run(readFileSync(path.join(here, 'widget-api.lua'), 'utf8'), 'widget-api.lua');
  run(readFileSync(path.join(here, 'events.lua'), 'utf8'), 'events.lua');
  run(readFileSync(path.join(here, 'game.lua'), 'utf8'), 'game.lua');
  run('NS = {}', 'ns');
  /** Loads files of the add-on, in order, as the game does. */
  function addon(files) {
    for (const f of files) run(readFileSync(path.join(ADDON, f), 'utf8'), f, ['GrimoireForever', 'NS']);
  }
  return { run, get, addon };
}
