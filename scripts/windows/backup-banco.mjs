// Copia segura do banco SQLite (funciona com o sistema ligado). Uso: node backup-banco.mjs <origem.db> <destino.db>
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
const [origem, destino] = process.argv.slice(2);
if (!origem || !destino) {
  console.error("uso: node backup-banco.mjs <origem.db> <destino.db>");
  process.exit(1);
}
if (fs.existsSync(destino)) fs.unlinkSync(destino);
const db = new DatabaseSync(origem);
db.prepare("VACUUM INTO ?").run(destino);
db.close();
