import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { geoNaturalEarth1, geoMercator, geoConicConformal, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const OUT_DIR = path.resolve(process.cwd(), 'src/data/maps');

function roundPath(d) {
  if (!d) return '';
  return d.replace(/(\d+\.\d{2,})/g, (m) => Number(m).toFixed(1));
}

function roundPt(pt) {
  if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return [0, 0];
  return [Number(pt[0].toFixed(1)), Number(pt[1].toFixed(1))];
}

async function generateWorld() {
  const topo = require('world-atlas/countries-110m.json');
  const fc = feature(topo, topo.objects.countries);
  const projection = geoNaturalEarth1().fitExtent(
    [
      [12, 12],
      [988, 508],
    ],
    fc,
  );
  const pathGen = geoPath(projection);

  const countries = fc.features
    .map((f) => {
      const d = roundPath(pathGen(f));
      if (!d) return null;
      const centroid = roundPt(pathGen.centroid(f));
      return {
        id: String(f.id ?? ''),
        name: f.properties?.name ?? String(f.id ?? ''),
        d,
        centroid,
      };
    })
    .filter(Boolean);

  const dossiers = [
    { id: 'ue_budget_mercosur', lonLat: [4.35, 50.85] },
    { id: 'ukraine_defense_ue', lonLat: [30.52, 50.45] },
    { id: 'moyen_orient', lonLat: [35.5, 33.89] },
    { id: 'commerce_us_chine', lonLat: [-77.04, 38.91] },
    { id: 'climat_cop', lonLat: [6.14, 46.2] },
    { id: 'energie_nucleaire', lonLat: [10.75, 59.91] },
    { id: 'afrique_sahel_maghreb', lonLat: [2.11, 13.51] },
    { id: 'indopacifique_outremer', lonLat: [166.46, -22.27] },
  ].map((item) => ({
    id: item.id,
    xy: roundPt(projection(item.lonLat)),
  }));

  await fs.writeFile(
    path.join(OUT_DIR, 'worldPaths.json'),
    JSON.stringify({ viewBox: '0 0 1000 520', license: 'ISC (world-atlas / Natural Earth)', countries, dossiers }),
  );
  console.log(`worldPaths.json: ${countries.length} countries`);
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function generateFrance() {
  const url =
    'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/regions-avec-outre-mer.geojson';
  const fc = await fetchJson(url);

  const dromCodes = new Set(['01', '02', '03', '04', '06']);
  const metroFeatures = fc.features.filter((f) => !dromCodes.has(String(f.properties?.code ?? '')));
  const metroFc = { type: 'FeatureCollection', features: metroFeatures };

  const metroProj = geoConicConformal()
    .center([2.45, 46.5])
    .parallels([44, 49])
    .fitExtent(
      [
        [155, 24],
        [775, 736],
      ],
      metroFc,
    );
  const metroPath = geoPath(metroProj);

  const dromBoxes = {
    '01': [[16, 40], [130, 145]],
    '02': [[16, 175], [130, 280]],
    '03': [[16, 310], [130, 445]],
    '04': [[16, 475], [130, 580]],
    '06': [[16, 610], [130, 715]],
  };

  const regions = [];
  for (const f of fc.features) {
    const code = String(f.properties?.code ?? '');
    const name = String(f.properties?.nom ?? '');
    if (!dromCodes.has(code)) {
      const d = roundPath(metroPath(f));
      if (d) {
        regions.push({ code, name, d, centroid: roundPt(metroPath.centroid(f)), isDrom: false });
      }
    } else {
      const box = dromBoxes[code];
      const p = geoMercator().fitExtent(box, f);
      const pg = geoPath(p);
      const d = roundPath(pg(f));
      if (d) {
        regions.push({ code, name, d, centroid: roundPt(pg.centroid(f)), isDrom: true });
      }
    }
  }

  const compositionBorders =
    'M12,32 H136 V152 H12 Z M12,167 H136 V287 H12 Z M12,302 H136 V452 H12 Z M12,467 H136 V587 H12 Z M12,602 H136 V722 H12 Z';

  await fs.writeFile(
    path.join(OUT_DIR, 'francePaths.json'),
    JSON.stringify({
      viewBox: '0 0 800 760',
      license: 'Licence Ouverte 2.0 (IGN Admin Express / Etalab)',
      compositionBorders,
      regions,
    }),
  );
  console.log(`francePaths.json: ${regions.length} regions`);
}

async function generateParis() {
  const url =
    'https://geo.api.gouv.fr/communes?codeDepartement=75&type=arrondissement-municipal&format=geojson&geometry=contour';
  const fc = await fetchJson(url);
  const projection = geoMercator().fitExtent(
    [
      [30, 30],
      [770, 530],
    ],
    fc,
  );
  const pathGen = geoPath(projection);

  const arrondissements = fc.features
    .map((f) => {
      const d = roundPath(pathGen(f));
      if (!d) return null;
      return {
        code: String(f.properties?.code ?? ''),
        name: String(f.properties?.nom ?? ''),
        d,
        centroid: roundPt(pathGen.centroid(f)),
      };
    })
    .filter(Boolean);

  const hubCoords = [
    { id: 'elysee', lonLat: [2.3166, 48.8704] },
    { id: 'matignon', lonLat: [2.3208, 48.8547] },
    { id: 'assemblee', lonLat: [2.3186, 48.8618] },
    { id: 'senat', lonLat: [2.3372, 48.8484] },
    { id: 'bercy', lonLat: [2.3761, 48.8396] },
    { id: 'beauvau', lonLat: [2.3167, 48.8722] },
    { id: 'quai_dorsay', lonLat: [2.316, 48.8628] },
    { id: 'balard_brienne', lonLat: [2.3188, 48.8594] },
    { id: 'conseil_constit', lonLat: [2.337, 48.8634] },
    { id: 'maison_radio', lonLat: [2.278, 48.8524] },
    { id: 'studios_tv', lonLat: [2.2718, 48.839] },
    { id: 'republique_concorde', lonLat: [2.3638, 48.8675] },
  ].map((h) => ({
    id: h.id,
    xy: roundPt(projection(h.lonLat)),
  }));

  await fs.writeFile(
    path.join(OUT_DIR, 'parisPaths.json'),
    JSON.stringify({
      viewBox: '0 0 800 560',
      license: 'Licence Ouverte 2.0 (IGN / geo.api.gouv.fr)',
      arrondissements,
      hubs: hubCoords,
    }),
  );
  console.log(`parisPaths.json: ${arrondissements.length} arrondissements, ${hubCoords.length} hubs`);
}

await fs.mkdir(OUT_DIR, { recursive: true });
await generateWorld();
await generateFrance();
await generateParis();
