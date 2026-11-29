import type { InfrastructureCapacity } from '../domain/types';
import type { StrategicInitiativeDefinition } from '../scenario/initiatives';

export type CapacityConstraint = 'installedITMW' | 'gridAllocationMW' | 'commissionedEquipmentMW' | 'operationalLimitMW';
const constraints: CapacityConstraint[] = ['installedITMW', 'gridAllocationMW', 'commissionedEquipmentMW', 'operationalLimitMW'];

function physicalCeiling(capacity: InfrastructureCapacity) {
  return Math.min(...constraints.map((key) => capacity[key]));
}

/** Static what-if, not a quarter forecast. Assumes selected projects complete,
 * current grid headroom remains available, and other conditions do not change.
 * No private data or engine mutations. Existing projects are excluded.
 */
export function previewInitiativePortfolio(
  capacity: InfrastructureCapacity,
  currentFirmHeadroomMW: number,
  initiatives: readonly StrategicInitiativeDefinition[],
) {
  const projected = { ...capacity };
  let remainingHeadroom = Math.max(0, currentFirmHeadroomMW);
  for (const { effect } of initiatives) {
    switch (effect.type) {
      case 'capacity-expansion':
        projected.installedITMW += effect.installedITMW;
        projected.operationalLimitMW += effect.operationalLimitMW;
        break;
      case 'equipment-reservation':
        projected.commissionedEquipmentMW += effect.commissionedEquipmentMW;
        break;
      case 'firm-power': {
        const grant = Math.min(remainingHeadroom, effect.gridAllocationMW);
        projected.gridAllocationMW += grant;
        remainingHeadroom -= grant;
        break;
      }
      case 'resilience':
        projected.reliability = Math.min(1, projected.reliability + effect.reliabilityGain);
        break;
      case 'market-study':
        break;
    }
  }
  const before = physicalCeiling(capacity);
  const after = physicalCeiling(projected);
  return {
    physicalBeforeMW: before,
    physicalAfterMW: after,
    effectiveBeforeMW: before * capacity.reliability,
    effectiveAfterMW: after * projected.reliability,
    limitingBefore: constraints.filter((key) => capacity[key] === before),
    limitingAfter: constraints.filter((key) => projected[key] === after),
  };
}
