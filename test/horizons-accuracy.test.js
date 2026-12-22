import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  getDeltaT,
  getLunarComplication,
  getPlanetaryPositions,
  getSolarPosition
} from '../src/engine/astronomy.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/horizons.json', import.meta.url), 'utf8'));

function referenceRows(body) {
  return fixture.bodies[body].map((values) => {
    const row = Object.fromEntries(fixture.columns.map((column, i) => [column, values[i]]));
    return { ...row, date: new Date(Math.round((row.jdUt - 2440587.5) * 86400000)) };
  });
}

function separationArcsec(raDegA, decDegA, raDegB, decDegB) {
  const rad = Math.PI / 180;
  const haversine =
    Math.sin(((decDegB - decDegA) * rad) / 2) ** 2 +
    Math.cos(decDegA * rad) * Math.cos(decDegB * rad) * Math.sin(((raDegB - raDegA) * rad) / 2) ** 2;
  return ((2 * Math.asin(Math.sqrt(haversine))) / rad) * 3600;
}

function assertWithinBudget(rows, errorOf, budget, unit) {
  assert.equal(rows.length, 50);
  for (const row of rows) {
    const error = Math.abs(errorOf(row));
    assert.ok(error <= budget, `error ${error} ${unit} exceeds ${budget} ${unit} on ${row.date.toISOString()}`);
  }
}

// Each budget is the largest error measured at the 50 dates (in brackets) plus a margin.
describe('Accuracy against JPL Horizons, 50 dates from 1900 to 2100', () => {
  it('ΔT is within 1.5 s before 1972 [1.01] and 0.01 s after [0.002]', () => {
    const rows = referenceRows('sun');
    assert.equal(rows.length, 50);
    for (const row of rows) {
      const budget = row.date.getUTCFullYear() < 1972 ? 1.5 : 0.01;
      const error = Math.abs(getDeltaT(row.date) - row.deltaTSeconds);
      assert.ok(error <= budget, `error ${error} s exceeds ${budget} s on ${row.date.toISOString()}`);
    }
  });

  it('Sun position is within 36 arcseconds [30.3]', () => {
    assertWithinBudget(referenceRows('sun'), (row) => {
      const sun = getSolarPosition(row.date);
      return separationArcsec(sun.rightAscensionDeg, sun.declinationDeg, row.raDeg, row.decDeg);
    }, 36, 'arcsec');
  });

  it('Moon illuminated fraction is within 0.0035 [0.0029]', () => {
    assertWithinBudget(referenceRows('moon'), (row) =>
      getLunarComplication(row.date).illuminationFraction - row.illuminatedPercent / 100, 0.0035, '');
  });

  it('Moon phase angle is within 2 degrees [1.57]', () => {
    assertWithinBudget(referenceRows('moon'), (row) => {
      const { phaseAngleDeg } = getLunarComplication(row.date);
      // Horizons reports the unsigned angle; the engine keeps the waning half above 180.
      const unsigned = phaseAngleDeg > 180 ? 360 - phaseAngleDeg : phaseAngleDeg;
      return unsigned - row.phaseAngleDeg;
    }, 2, 'deg');
  });

  for (const { body, budget, measured } of [
    { body: 'venus', budget: 90, measured: 74.3 },
    { body: 'mars', budget: 100, measured: 85.9 },
    { body: 'jupiter', budget: 600, measured: 504.2 }
  ]) {
    it(`${body} position is within ${budget} arcseconds [${measured}]`, () => {
      assertWithinBudget(referenceRows(body), (row) => {
        const planet = getPlanetaryPositions(row.date)[body];
        return separationArcsec(planet.raHours * 15, planet.decDeg, row.raDeg, row.decDeg);
      }, budget, 'arcsec');
    });
  }
});
