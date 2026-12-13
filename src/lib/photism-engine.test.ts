import {describe,it,expect} from 'vitest';
import {photismFrame,spectrumBands,silentBands} from './photism-engine';
describe('Photism resonance',()=>{
 it('separates frequency bands',()=>{
  const bins=new Uint8Array(1024);bins[5]=255;const b=spectrumBands(bins,48000,2048);
  expect(b.bass).toBeGreaterThan(0);expect(b.mid).toBe(0);expect(b.treble).toBe(0);
 });
 it('bounds response and disables effects immediately',()=>{
  const a=photismFrame({bass:5,mid:1,treble:1},1,silentBands());
  expect(a.bass).toBeGreaterThan(0);expect(a.bass).toBeLessThan(1);
  expect(a.spark).toBeGreaterThan(0);const off=photismFrame({},0,a);
  expect(off.warp).toBe(0);expect(off.curl).toBe(0);expect(off.spark).toBe(0);
 });
});