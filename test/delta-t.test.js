import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  getDeltaT,
  getLunarComplication,
  getSolarPosition
} from '../src/engine/astronomy.js';

describe('Terrestrial Time (ΔT)', () => {
  it('uses the exact UTC leap-second offset from 1972 onwards', () => {
    // TT - UTC = 32.184 s + (TAI - UTC)
    assert.equal(getDeltaT(new Date('1972-01-01T00:00:00Z')).toFixed(3), '42.184');
    assert.equal(getDeltaT(new Date('1972-06-30T23:59:59Z')).toFixed(3), '42.184');
    assert.equal(getDeltaT(new Date('1972-07-01T00:00:00Z')).toFixed(3), '43.184');
    assert.equal(getDeltaT(new Date('2000-01-01T12:00:00Z')).toFixed(3), '64.184');
    assert.equal(getDeltaT(new Date('2016-12-31T23:59:59Z')).toFixed(3), '68.184');
    assert.equal(getDeltaT(new Date('2017-01-01T00:00:00Z')).toFixed(3), '69.184');
  });

  it('holds the last announced offset for future dates', () => {
    assert.equal(getDeltaT(new Date('2100-01-01T00:00:00Z')).toFixed(3), '69.184');
  });

  it('is continuous where the historical polynomials meet', () => {
    for (const year of [1600, 1700, 1800, 1860, 1900, 1920, 1941, 1961, 1972]) {
      const boundary = Date.UTC(year, 0, 1);
      const day = 86400000;
      const step = Math.abs(getDeltaT(boundary + day) - getDeltaT(boundary - day));
      assert.ok(step < 1, `ΔT jumps by ${step} s at ${year}`);
    }
  });

  it('falls back to J2000.0 for invalid input', () => {
    assert.equal(getDeltaT(new Date(NaN)).toFixed(3), '64.184');
    assert.equal(getDeltaT(undefined).toFixed(3), '64.184');
  });

  it('feeds Terrestrial Time to the lunar series', () => {
    // J2000.0 is 12:00:00 TT, i.e. 11:58:55.816 UTC. There T = 0, so the mean
    // elongation is exactly the constant term of Meeus eq. 47.2.
    const j2000 = new Date('2000-01-01T11:58:55.816Z');
    const expectedAge = (297.8501921 / 360) * 29.530588853;
    const { lunarAgeDays } = getLunarComplication(j2000);
    assert.ok(Math.abs(lunarAgeDays - expectedAge) < 1e-6, `lunar age ${lunarAgeDays}, expected ${expectedAge}`);
  });

  it('keeps the subsolar longitude on UTC', () => {
    const date = new Date('2024-06-21T12:00:00Z');
    const { subsolarPoint, equationOfTimeMinutes } = getSolarPosition(date);
    assert.ok(Math.abs(subsolarPoint.longitudeDeg + equationOfTimeMinutes / 4) < 1e-9);
  });
});
