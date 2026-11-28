import { describe, expect, it } from 'vitest';
import { createComputeBottleneckState } from '../scenario/computeBottleneck';
import { COMPUTE_BOTTLENECK_INITIATIVES } from '../scenario/initiatives';
import { previewInitiativePortfolio } from '../systems/initiativePreview';

const selected = (...ids: string[]) => COMPUTE_BOTTLENECK_INITIATIVES.filter((item) => ids.includes(item.id));
const capacity = createComputeBottleneckState().operatingCompanies[0]!.capacity;

describe('initiative portfolio preview', () => {
  it('shows why expansion alone cannot resolve the initial grid constraint', () => {
    const result = previewInitiativePortfolio(capacity, 2, selected('capacity-expansion-phase-i'));
    expect(result.physicalBeforeMW).toBe(20);
    expect(result.physicalAfterMW).toBe(20);
    expect(result.limitingAfter).toEqual(['gridAllocationMW']);
  });
  it('shows multiple tied constraints and caps power by available headroom', () => {
    const result = previewInitiativePortfolio(capacity, 2, selected('negotiate-firm-power'));
    expect(result.physicalAfterMW).toBe(22);
    expect(result.limitingAfter).toEqual(['gridAllocationMW', 'operationalLimitMW']);
    expect(previewInitiativePortfolio(capacity, 0.5, selected('negotiate-firm-power')).physicalAfterMW).toBe(20.5);
  });
  it('separates reliability improvements from physical capacity', () => {
    const result = previewInitiativePortfolio(capacity, 2, selected('resilience-security-program'));
    expect(result.physicalAfterMW).toBe(20);
    expect(result.effectiveAfterMW).toBeCloseTo(19.8);
    expect(result.effectiveAfterMW).toBeGreaterThan(result.effectiveBeforeMW);
  });
  it('keeps input unchanged and market research capacity-neutral', () => {
    const snapshot = { ...capacity };
    const result = previewInitiativePortfolio(capacity, 2, selected('commission-market-study'));
    expect(result.effectiveAfterMW).toBe(result.effectiveBeforeMW);
    expect(capacity).toEqual(snapshot);
  });
});
