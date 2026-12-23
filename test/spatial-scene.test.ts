import { describe, expect, it } from 'vitest';
import { getSpatialEngineScene } from '../src/shared/spatialConfig';
import { resolveQueryProduct } from '../src/shared/submitQuery';

describe('query product to spatial scene', () => {
  it('maps qingsys to terrain and other products to core', () => {
    expect(getSpatialEngineScene('qingsys')).toBe('terrain');
    expect(getSpatialEngineScene('myledger')).toBe('core');
    expect(getSpatialEngineScene('agentcue')).toBe('core');
  });

  it('falls back to the default qingsys terrain scene for invalid product params', () => {
    const resolved = resolveQueryProduct('not-exist');
    expect(resolved.productId).toBe('qingsys');
    expect(getSpatialEngineScene(resolved.productId)).toBe('terrain');
  });
});
