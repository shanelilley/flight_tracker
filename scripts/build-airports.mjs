#!/usr/bin/env node
// Downloads the OurAirports database (public domain) and writes a compact index used for map overlays.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const out = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/server/data/airports.json');
const TYPES = { large_airport: 'L', medium_airport: 'M', small_airport: 'S', heliport: 'H' };

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

const res = await fetch(SOURCE, { headers: { 'User-Agent': 'FlightTracker data build' } });
if (!res.ok) throw new Error(`Download failed: ${res.status}`);
const [header, ...rows] = parseCsv(await res.text());
const col = Object.fromEntries(header.map((h, i) => [h, i]));

const round = (v) => Math.round(Number(v) * 1e5) / 1e5;
const airports = [];
for (const r of rows) {
  const t = TYPES[r[col.type]];
  if (!t) continue;
  const iata = r[col.iata_code] || '';
  const icao = r[col.icao_code] || r[col.gps_code] || '';
  // Small airfields and heliports are only useful when they carry a recognisable code.
  if ((t === 'S' || t === 'H') && !icao && !iata) continue;
  if (t === 'S' && r[col.scheduled_service] !== 'yes' && !/^[A-Z]{4}$/.test(icao)) continue;
  const elev = r[col.elevation_ft] === '' ? null : Number(r[col.elevation_ft]);
  airports.push([
    icao || r[col.ident],
    t,
    r[col.name],
    round(r[col.latitude_deg]),
    round(r[col.longitude_deg]),
    elev,
    iata,
    r[col.municipality] || '',
    r[col.iso_country] || '',
  ]);
}

const order = { L: 0, M: 1, H: 2, S: 3 };
airports.sort((a, b) => order[a[1]] - order[b[1]] || a[0].localeCompare(b[0]));

mkdirSync(dirname(out), { recursive: true });
const json = JSON.stringify({
  source: 'OurAirports (public domain) — https://ourairports.com/data/',
  generated: new Date().toISOString().slice(0, 10),
  fields: ['ident', 'type', 'name', 'lat', 'lon', 'elevationFt', 'iata', 'municipality', 'country'],
  rows: airports,
});
writeFileSync(out, json);
const counts = airports.reduce((acc, a) => ((acc[a[1]] = (acc[a[1]] ?? 0) + 1), acc), {});
console.log(
  `Wrote ${airports.length} airports (${JSON.stringify(counts)}) — ${(json.length / 1024).toFixed(0)} KiB → ${out}`,
);
