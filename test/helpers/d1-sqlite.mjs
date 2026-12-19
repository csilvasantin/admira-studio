/* D1 de mentira sobre node:sqlite, con la forma y las manías de la de Cloudflare que nos importan:
 *   - prepare/bind/first/all/run/batch/exec, con `meta.changes` y RETURNING;
 *   - `bind` devuelve otra sentencia (la original se puede reutilizar);
 *   - `undefined`, bigint y un número de parámetros equivocado son errores, no NULL;
 *   - `batch` es una transacción: o todo o nada;
 *   - cada llamada espera antes de ejecutar, para que dos peticiones simultáneas se entrelacen de verdad.
 *
 *   const db = crearD1();            → se usa como env.AUTH_DB
 *   db.sqlite                        → DatabaseSync, para mirar o estropear filas desde la prueba
 *   db.consultas                     → SQL ejecutado, en orden
 *   db.fallarCon(error | null)       → a partir de ahí, toda operación lanza ese error
 *   crearDirectorio(db, usuarios)    → pixeria_users, vacía (la de _auth.js), y las tablas de admiranext.com: [{email, role, status, expires_at, proyectos:['commercial:…']}]
 */
import {DatabaseSync} from 'node:sqlite';

const MAX_PARAMETROS = 100;

export function crearD1() {
  const sqlite = new DatabaseSync(':memory:');
  const db = {sqlite, consultas: []};
  let fallo = null;

  const viaje = async () => {
    await new Promise(resolve => setImmediate(resolve));
    if (fallo) throw fallo;
  };

  // Siempre síncrona: entre el primer byte y el último de una sentencia no se cuela nadie, como en D1.
  function ejecutar({sql, valores}) {
    const esperados = contarParametros(sql);
    if (esperados !== valores.length) throw new Error(`D1_ERROR: Wrong number of parameter bindings (${valores.length}, se esperaban ${esperados})`);
    db.consultas.push(sql);
    const antes = sqlite.prepare('SELECT total_changes() AS n').get().n;
    const results = sqlite.prepare(sql).all(...valores).map(fila => ({...fila}));
    const changes = sqlite.prepare('SELECT total_changes() AS n').get().n - antes;
    return {success: true, results, meta: {changes, changed_db: changes > 0, duration: 0}};
  }

  function sentencia(sql, valores) {
    const s = {
      bind: (...nuevos) => sentencia(sql, nuevos.map(aValorD1)),
      async all() { await viaje(); return ejecutar({sql, valores}); },
      async run() { await viaje(); return ejecutar({sql, valores}); },
      async first(columna) {
        await viaje();
        const fila = ejecutar({sql, valores}).results[0];
        if (!fila) return null;
        if (columna === undefined) return fila;
        if (!Object.hasOwn(fila, columna)) throw new Error(`D1_ERROR: Column not found (${columna})`);
        return fila[columna];
      },
    };
    internos.set(s, {sql, valores});
    return s;
  }
  const internos = new WeakMap();

  db.prepare = sql => sentencia(sql, []);
  db.batch = async sentencias => {
    await viaje();
    sqlite.exec('BEGIN');
    try {
      const resultados = sentencias.map(s => ejecutar(internos.get(s)));
      sqlite.exec('COMMIT');
      return resultados;
    } catch (e) {
      sqlite.exec('ROLLBACK');
      throw e;
    }
  };
  db.exec = async sql => {
    await viaje();
    sqlite.exec(sql);
    return {count: sql.split('\n').filter(l => l.trim()).length, duration: 0};
  };
  db.fallarCon = error => { fallo = error; };
  return db;
}

function aValorD1(valor) {
  if (typeof valor === 'boolean') return valor ? 1 : 0;
  if (valor === null || ['string', 'number'].includes(typeof valor) || valor instanceof Uint8Array) return valor;
  throw new Error(`D1_TYPE_ERROR: Type '${typeof valor}' not supported for value '${String(valor)}'`);
}

// Huecos ? o ?N, sin contar los que estén dentro de textos o comentarios.
function contarParametros(sql) {
  const limpio = sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\//g, ' ');
  const huecos = [...limpio.matchAll(/\?(\d*)/g)].map(m => m[1]);
  const numerados = huecos.filter(Boolean).map(Number);
  if (numerados.length && numerados.length !== huecos.length) throw new Error('D1: no mezclar ? y ?N en la misma sentencia');
  const n = numerados.length ? Math.max(...numerados) : huecos.length;
  if (n > MAX_PARAMETROS) throw new Error('D1_ERROR: too many SQL variables');
  return n;
}

export function crearDirectorio(db, usuarios = []) {
  db.sqlite.exec(`
    CREATE TABLE IF NOT EXISTS pixeria_users (email TEXT PRIMARY KEY, google_sub TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')), session_version INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, last_login_at INTEGER);
    CREATE TABLE IF NOT EXISTS admiranext_users (email TEXT PRIMARY KEY, role TEXT, account_kind TEXT, status TEXT, expires_at INTEGER);
    CREATE TABLE IF NOT EXISTS admiranext_user_projects (user_email TEXT, project_key TEXT);
    CREATE TABLE IF NOT EXISTS admiranext_commercial_projects (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    INSERT OR IGNORE INTO admiranext_commercial_projects VALUES
      ('admira','Admira'), ('altadis','Altadis'), ('starbucks','Starbucks'), ('sneakers-store','Sneakers Store');`);
  for (const u of usuarios) {
    db.sqlite.prepare('INSERT INTO admiranext_users VALUES(?,?,?,?,?)')
      .run(u.email, u.role ?? 'editor', u.account_kind ?? 'team', u.status ?? 'active', u.expires_at ?? null);
    for (const clave of u.proyectos || []) db.sqlite.prepare('INSERT INTO admiranext_user_projects VALUES(?,?)').run(u.email, clave);
  }
  return db;
}
