import { describe, expect, it } from 'vitest';
import { initializeGame } from '../engine/initialize';
import { moneyFromCents } from '../domain/money';
import { calculateOperatingQuarter } from '../systems/economy';
import { advanceAutonomousActors } from '../systems/actors';
import { buildQuarterReport } from '../systems/quarterReport';
import { createRandomState, nextRandom } from '../engine/random';
import { validateGameState } from '../domain/invariants';
import { advanceQuarter } from '../engine/advanceQuarter';
import { calculateCreditAssessment } from '../systems/finance';
import { assessFinancialHealth } from '../systems/financialHealth';

describe('The Compute Bottleneck opening state', () => {
  it('initializes with valid ownership and entity references', () => {
    const state = initializeGame(2035);
    expect(validateGameState(state)).toEqual([]);
    expect(state.ownership.reduce((sum, stake) => sum + stake.shares, 0)).toBe(10_000_000);
  });

  it('reconciles the opening operating quarter', () => {
    const state = initializeGame();
    const company = state.operatingCompanies[0]!;
    const market = state.regionalMarkets[0]!;
    const result = calculateOperatingQuarter(company, market);

    expect(result.effectiveCapacityMW).toBeCloseTo(19.7, 8);
    expect(result.deliveredWorkloadMW).toBe(17);
    expect(result.energyConsumedMWh).toBe(36_720);
    expect(result.revenueCents).toBe(816_500_000);
    expect(result.energyCostCents).toBe(264_384_000);
    expect(result.totalOperatingCostCents).toBe(565_384_000);
    expect(result.operatingCashContributionCents).toBe(251_116_000);
  });

  it('applies contract-specific service credits when provider reliability misses the SLA', () => {
    const state = initializeGame();
    const company = state.operatingCompanies[0]!;
    const market = state.regionalMarkets[0]!;
    const breached = {
      ...company,
      capacity: { ...company.capacity, reliability: 0.97 },
    };
    const result = calculateOperatingQuarter(breached, market);

    // Only the two fixed-term agreements carry a 98% SLA and 5% credit.
    expect(result.grossRevenueCents).toBe(816_500_000);
    expect(result.serviceCreditCents).toBe(32_525_000);
    expect(result.revenueCents).toBe(783_975_000);
    expect(result.fulfilledContracts.map((line) => line.serviceCreditCents)).toEqual([
      20_400_000, 12_125_000, 0,
    ]);
  });

  it('recognizes revenue only for delivered workload and protects contracted demand first', () => {
    const state = initializeGame();
    const company = state.operatingCompanies[0]!;
    const market = state.regionalMarkets[0]!;
    const constrained = {
      ...company,
      deliveredWorkloadMW: 10,
      capacity: { ...company.capacity, gridAllocationMW: 10.2, reliability: 1 },
    };
    const result = calculateOperatingQuarter(constrained, market);

    expect(result.deliveredWorkloadMW).toBe(10);
    expect(result.fulfilledContracts.map((line) => line.deliveredMW)).toEqual([8, 2, 0]);
    expect(result.revenueCents).toBe(505_000_000);
  });

  it('keeps subsidiary and holding cash legally separate', () => {
    const state = initializeGame();
    const report = buildQuarterReport(state);
    const nodeworks = report.entityCashBridges.find((line) => line.organizationId === 'nodeworks')!;
    const meridian = report.entityCashBridges.find((line) => line.organizationId === 'meridian-group')!;

    expect(report.totalInterestExpenseCents).toBe(37_500_000);
    expect(nodeworks.interestExpenseCents).toBe(31_500_000);
    expect(nodeworks.netCashChangeCents).toBe(251_116_000);
    expect(nodeworks.closingCashCents).toBe(671_116_000);
    expect(meridian.interestExpenseCents).toBe(6_000_000);
    expect(meridian.closingCashCents).toBe(1_400_000_000);
  });

  it('produces repeatable pseudo-random sequences for the same seed', () => {
    const first = createRandomState(42);
    const second = createRandomState(42);
    const a = nextRandom(first);
    const b = nextRandom(second);
    expect(a).toEqual(b);
    expect(nextRandom(a.nextState)).toEqual(nextRandom(b.nextState));
  });

  it('rejects an ownership ledger that does not reconcile', () => {
    const state = initializeGame();
    state.ownership[0] = { ...state.ownership[0]!, shares: 7_199_999 };
    expect(validateGameState(state).some((issue) => issue.code === 'ownership.share_ledger_mismatch')).toBe(true);
  });
});


describe('autonomous customer allocation', () => {
  it('reuses capacity released by the previous flexible allocation before assigning the new quarter', () => {
    const state = initializeGame(2035);
    state.actors = state.actors.map((actor) => {
      if (actor.organizationId === 'asterion-ai') {
        return { ...actor, hiddenMetrics: {
          ...actor.hiddenMetrics,
          demandMW: 33,
          kestrelFlexibleMW: 10,
          otherProviderCapacityMW: 0,
        } };
      }
      if (actor.organizationId === 'kestrel-compute') {
        return { ...actor, hiddenMetrics: {
          ...actor.hiddenMetrics,
          effectiveCapacityMW: 30,
          currentWorkloadMW: 29,
        } };
      }
      return actor;
    });

    const result = advanceAutonomousActors(state);
    const customer = result.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    const assigned = (customer.hiddenMetrics.nodeworksFlexibleMW ?? 0) +
      (customer.hiddenMetrics.kestrelFlexibleMW ?? 0) +
      (customer.hiddenMetrics.otherFlexibleMW ?? 0);
    const expectedFlexibleDemand = Math.max(0,
      customer.hiddenMetrics.demandMW - (customer.hiddenMetrics.nodeworksContractMW ?? 0) -
      (customer.hiddenMetrics.kestrelContractMW ?? 0));

    expect(assigned).toBeCloseTo(expectedFlexibleDemand, 8);
    expect(customer.hiddenMetrics.kestrelFlexibleMW).toBeGreaterThan(1);
  });
});

describe('operating turnaround actions', () => {
  it('applies persistent expense reductions and their operational trade-offs', () => {
    const state = initializeGame(2035);
    const openingCompany = state.operatingCompanies.find((item) => item.organizationId === 'nodeworks')!;
    const openingOrganization = state.organizations.find((item) => item.id === 'nodeworks')!;
    const result = advanceQuarter(state, {
      turnaroundActions: [
        { companyId: 'nodeworks', actionId: 'workforce-reset' },
        { companyId: 'nodeworks', actionId: 'maintenance-deferral' },
      ],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const company = result.state.operatingCompanies.find((item) => item.organizationId === 'nodeworks')!;
    const organization = result.state.organizations.find((item) => item.id === 'nodeworks')!;
    expect(company.cashCosts.operationsAndStaffingCents).toBe(Math.round(openingCompany.cashCosts.operationsAndStaffingCents * 0.7));
    expect(company.cashCosts.maintenanceCents).toBe(Math.round(openingCompany.cashCosts.maintenanceCents * 0.6));
    expect(company.capacity.reliability).toBeCloseTo(openingCompany.capacity.reliability - 0.003, 8);
    expect(organization.reputation).toBeLessThanOrEqual(openingOrganization.reputation - 1);
    expect(company.turnaroundActions).toEqual(['workforce-reset', 'maintenance-deferral']);
    expect(result.report.companies[0]!.operations.totalOperatingCostCents)
      .toBeLessThan(buildQuarterReport(state).companies[0]!.operations.totalOperatingCostCents);
    expect(validateGameState(result.state)).toEqual([]);
  });

  it('prevents a turnaround action from being stacked more than once', () => {
    const state = initializeGame();
    const first = advanceQuarter(state, {
      turnaroundActions: [{ companyId: 'nodeworks', actionId: 'vendor-renegotiation' }],
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const repeated = advanceQuarter(first.state, {
      turnaroundActions: [{ companyId: 'nodeworks', actionId: 'vendor-renegotiation' }],
    });
    expect(repeated.ok).toBe(false);
    if (repeated.ok) return;
    expect(repeated.issues).toContainEqual(expect.objectContaining({
      code: 'command.turnaround_already_applied',
    }));
  });
});

describe('financial health assessment', () => {
  it('classifies the opening operating company as stable with positive operating cash flow', () => {
    const state = initializeGame(2035);
    const report = buildQuarterReport(state);
    const health = assessFinancialHealth(state, report, 'nodeworks');

    expect(health?.status).toBe('stable');
    expect(health?.operatingCashContributionCents).toBeGreaterThan(0);
    expect(health?.cashRunwayQuarters).toBeNull();
    expect(health?.reasons).toEqual([]);
  });

  it('surfaces short cash runway, arrears and default as distress reasons', () => {
    const opening = initializeGame(2035);
    const state = {
      ...opening,
      organizations: opening.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: moneyFromCents(100_000) }
        : item),
      operatingCompanies: opening.operatingCompanies.map((item) => item.organizationId === 'nodeworks'
        ? { ...item, cashCosts: { ...item.cashCosts,
          operationsAndStaffingCents: moneyFromCents(item.cashCosts.operationsAndStaffingCents + 1_000_000_000) } }
        : item),
      debts: opening.debts.map((item) => item.borrowerId === 'nodeworks'
        ? { ...item, arrearsInterestCents: moneyFromCents(250_000), paymentStatus: 'defaulted' as const }
        : item),
    };
    const report = buildQuarterReport(state);
    const health = assessFinancialHealth(state, report, 'nodeworks');

    expect(health?.status).toBe('distressed');
    expect(health?.debtArrearsCents).toBe(250_000);
    expect(health?.defaultedDebtCount).toBeGreaterThan(0);
    expect(health?.reasons).toContain('Contractual debt service is already in arrears.');
    expect(health?.reasons).toContain('At least one debt instrument is in default.');
  });

  it('does not pool holding-company liquidity into subsidiary runway', () => {
    const opening = initializeGame(2035);
    const state = {
      ...opening,
      organizations: opening.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: moneyFromCents(50_000) }
        : item.id === 'meridian-group' ? { ...item, cashCents: moneyFromCents(5_000_000_000) } : item),
      operatingCompanies: opening.operatingCompanies.map((item) => item.organizationId === 'nodeworks'
        ? { ...item, cashCosts: { ...item.cashCosts,
          operationsAndStaffingCents: moneyFromCents(item.cashCosts.operationsAndStaffingCents + 1_000_000_000) } }
        : item),
    };
    const health = assessFinancialHealth(state, buildQuarterReport(state), 'nodeworks');

    expect(health?.cashRunwayQuarters).toBeLessThan(1);
  });
});

describe('long-horizon economic stress boundary', () => {
  it('detects unattended operating-company distress and trade-creditor arrears before the seventh year', () => {
    let state = initializeGame(2035);
    const openingQuarter = state.quarter;
    const observedEnergyPrices: number[] = [];
    const observedDemand: number[] = [];
    let firstPayableQuarter: number | undefined;

    for (let turn = 0; turn < 48; turn += 1) {
      const result = advanceQuarter(state);
      expect(result.ok, result.ok ? undefined : `quarter ${state.quarter}: ${JSON.stringify(result.issues)}`).toBe(true);
      if (!result.ok) return;
      state = result.state;
      expect(state.quarter).toBe(openingQuarter + turn + 1);
      expect(validateGameState(state)).toEqual([]);
      expect(state.organizations.every((item) =>
        Number.isFinite(item.cashCents) && Number.isFinite(item.debtCents) &&
        item.cashCents >= 0 && item.debtCents >= 0,
      )).toBe(true);
      expect(state.debts.every((item) =>
        Number.isFinite(item.principalCents) && item.principalCents >= 0 &&
        Number.isFinite(item.arrearsInterestCents ?? 0) &&
        Number.isFinite(item.arrearsPrincipalCents ?? 0),
      )).toBe(true);
      expect(result.report.companies.every((item) =>
        Number.isFinite(item.operations.revenueCents) &&
        Number.isFinite(item.operations.totalOperatingCostCents) &&
        Number.isFinite(item.operations.operatingCashContributionCents),
      )).toBe(true);

      observedEnergyPrices.push(state.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh);
      observedDemand.push(state.actors.find((item) => item.organizationId === 'asterion-ai')!.hiddenMetrics.demandMW ?? 0);
      const unpaidNodeWorks = (state.operatingPayables ?? []).some((payable) =>
        payable.entityId === 'nodeworks' && payable.outstandingAmountCents > 0);
      if (unpaidNodeWorks) {
        firstPayableQuarter = state.quarter;
        break;
      }
    }

    expect(firstPayableQuarter).toBeDefined();
    expect(firstPayableQuarter).toBeLessThan(29);
    expect(observedEnergyPrices.every((value) => Number.isFinite(value) && value > 0)).toBe(true);
    expect(observedDemand.at(-1)).toBeGreaterThan(observedDemand[0]!);
    const report = buildQuarterReport(state);
    const operations = report.companies.find((item) => item.companyId === 'nodeworks')!.operations;
    const health = assessFinancialHealth(state, report, 'nodeworks')!;
    expect(operations.operatingCashContributionCents).toBeLessThan(0);
    expect(operations.totalOperatingCostCents).toBeGreaterThan(operations.revenueCents);
    expect(health.overdueOperatingPayablesCents).toBeGreaterThan(0);
    expect(health.status).toBe('distressed');
    expect(validateGameState(state)).toEqual([]);
  });
});

describe('managed long-horizon economic stability', () => {
  it('can sustain a 12-year run when management responds with a full turnaround plan', () => {
    let state = initializeGame(2035);
    const actions = [
      'workforce-reset',
      'maintenance-deferral',
      'vendor-renegotiation',
      'facility-consolidation',
    ] as const;

    for (let turn = 0; turn < 48; turn += 1) {
      const renewalWindow = new Set(buildQuarterReport(state).contractsInRenewalWindow ?? []);
      const contractRenewals = state.operatingCompanies[0]!.contracts
        .filter((contract) => renewalWindow.has(contract.id))
        .map((contract) => ({
          contractId: contract.id,
          offeredPriceCentsPerMWQuarter: contract.id === 'asterion-contract-a' ? 53_000_000 : 50_000_000,
          offeredWorkloadMW: contract.id === 'asterion-contract-a' ? 8 : 5,
          termQuarters: 4,
        }));
      const commands = {
        ...(turn === 0 ? { turnaroundActions: actions.map((actionId) => ({ companyId: 'nodeworks', actionId })) } : {}),
        contractRenewals,
      };
      const result = advanceQuarter(state, commands);
      expect(result.ok, result.ok ? undefined : `turn ${turn + 1}, quarter ${state.quarter}: ${JSON.stringify(result.issues)}; ${JSON.stringify(buildQuarterReport(state).companies.find((item) => item.companyId === 'nodeworks')?.operations)}`).toBe(true);
      if (!result.ok) return;
      state = result.state;
      expect(state.quarter).toBe(turn + 2);
      expect(validateGameState(state)).toEqual([]);
      expect(state.organizations.every((item) => item.cashCents >= 0 && item.debtCents >= 0)).toBe(true);
    }

    const company = state.operatingCompanies.find((item) => item.organizationId === 'nodeworks')!;
    expect(company.turnaroundActions).toHaveLength(4);
    expect(state.quarter).toBe(49);
  });
});

describe('explicit debt principal repayments', () => {
  it("repays principal from the borrower's own cash and leaves current-quarter interest unchanged", () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      debtRepayments: [{ debtId: 'nodeworks-infrastructure-debt', principalCents: 100_000_000 }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const debt = result.state.debts.find((item) => item.id === 'nodeworks-infrastructure-debt')!;
    const nodeworks = result.state.organizations.find((item) => item.id === 'nodeworks')!;
    const bridge = result.report.entityCashBridges.find((item) => item.organizationId === 'nodeworks')!;
    const lender = result.state.organizations.find((item) => item.id === 'frontier-development-bank')!;
    const openingLenderCapacity = state.lenders.find((item) => item.organizationId === 'frontier-development-bank')!.availableCapacityCents;
    const lenderBridge = result.report.entityCashBridges.find((item) => item.organizationId === 'frontier-development-bank')!;
    expect(debt.principalCents).toBe(1_300_000_000);
    expect(nodeworks.debtCents).toBe(1_300_000_000);
    expect(nodeworks.cashCents).toBe(539_616_000);
    expect(bridge.interestExpenseCents).toBe(31_500_000);
    expect(bridge.financingCashFlowCents).toBe(-100_000_000);
    expect(bridge.closingCashCents).toBe(539_616_000);
    expect(lenderBridge.principalReceivedCents).toBe(100_000_000);
    expect(lenderBridge.interestIncomeCents).toBe(31_500_000);
    expect(lender.cashCents).toBe(lenderBridge.closingCashCents);
    expect(result.state.lenders.find((item) => item.organizationId === 'frontier-development-bank')!.availableCapacityCents)
      .toBe(openingLenderCapacity + 100_000_000);
    expect(result.report.debtRepayments).toEqual([{
      debtId: 'nodeworks-infrastructure-debt',
      borrowerId: 'nodeworks',
      lenderId: 'frontier-development-bank',
      principalCents: 100_000_000,
      repaymentType: 'voluntary',
    }]);
    expect(state.debts.find((item) => item.id === 'nodeworks-infrastructure-debt')!.principalCents).toBe(1_400_000_000);
  });

  it('keeps a subsidiary debt repayment on the subsidiary balance sheet', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      debtRepayments: [{ debtId: 'nodeworks-infrastructure-debt', principalCents: 400_000_000 }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.organizations.find((item) => item.id === 'meridian-group')!.cashCents).toBe(1_394_000_000);
    expect(result.state.organizations.find((item) => item.id === 'nodeworks')!.cashCents).toBe(239_616_000);
  });

  it('automatically services scheduled principal and records it as a financing outflow', () => {
    const state = initializeGame();
    state.debts = state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
      ? { ...debt, scheduledPrincipalCentsPerQuarter: 50_000_000 as typeof debt.principalCents }
      : debt);
    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')!.principalCents).toBe(1_350_000_000);
    expect(result.state.organizations.find((item) => item.id === 'nodeworks')!.debtCents).toBe(1_350_000_000);
    expect(result.report.debtRepayments).toContainEqual({
      debtId: 'nodeworks-infrastructure-debt', borrowerId: 'nodeworks',
      lenderId: 'frontier-development-bank', principalCents: 50_000_000, repaymentType: 'scheduled',
    });
    expect(result.report.entityCashBridges.find((item) => item.organizationId === 'nodeworks')!.financingCashFlowCents).toBe(-50_000_000);
  });

  it('repays the remaining principal in full when a debt reaches maturity', () => {
    const state = initializeGame();
    state.debts = state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
      ? { ...debt, maturityQuarter: 1 }
      : debt);
    const nodeworks = state.organizations.find((item) => item.id === 'nodeworks')!;
    nodeworks.cashCents = 2_000_000_000 as typeof nodeworks.cashCents;
    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')!.principalCents).toBe(0);
    expect(result.state.organizations.find((item) => item.id === 'nodeworks')!.debtCents).toBe(0);
    expect(result.report.debtRepayments).toContainEqual({
      debtId: 'nodeworks-infrastructure-debt', borrowerId: 'nodeworks',
      lenderId: 'frontier-development-bank', principalCents: 1_400_000_000, repaymentType: 'maturity',
    });
  });

  it('records missed scheduled principal as arrears and declares default after two missed quarters', () => {
    const state = initializeGame();
    state.debts = state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
      ? { ...debt, scheduledPrincipalCentsPerQuarter: 2_000_000_000 as typeof debt.principalCents }
      : debt);
    const first = advanceQuarter(state);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const firstDebt = first.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')!;
    expect(firstDebt.principalCents).toBe(1_400_000_000);
    expect(firstDebt.arrearsPrincipalCents).toBe(1_400_000_000);
    expect(firstDebt.overdueQuarters).toBe(1);
    expect(firstDebt.paymentStatus).toBe('overdue');
    expect(first.report.debtArrears?.[0]?.status).toBe('overdue');

    const second = advanceQuarter(first.state);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const secondDebt = second.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')!;
    expect(secondDebt.paymentStatus).toBe('defaulted');
    expect(secondDebt.overdueQuarters).toBe(2);
    expect(validateGameState(second.state)).toEqual([]);
  });

  it('accrues interest without compounding arrears and remits only actual cash to the lender', () => {
    const state = initializeGame();
    state.organizations = state.organizations.map((item) => item.id === 'nodeworks'
      ? { ...item, cashCents: 10_000_000 as typeof item.cashCents } : item);
    state.operatingCompanies = state.operatingCompanies.map((company) => ({
      ...company, deliveredWorkloadMW: 0,
      cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
        networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
    }));
    const openingLenderCash = state.organizations.find((item) => item.id === 'frontier-development-bank')!.cashCents;
    const first = advanceQuarter(state);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const firstDebt = first.state.debts.find((item) => item.id === 'nodeworks-infrastructure-debt')!;
    const firstInterest = first.report.debtInterestService?.find((item) => item.debtId === firstDebt.id);
    if (!firstInterest) throw new Error('Missing expected debt interest service line');
    expect(firstInterest.lenderId).toBe('frontier-development-bank');
    expect(firstInterest.accruedInterestCents).toBe(31_500_000);
    expect(firstInterest.interestPaidCents).toBe(10_000_000);
    expect(firstInterest.closingInterestArrearsCents).toBe(21_500_000);
    expect(firstDebt.principalCents).toBe(1_400_000_000);
    expect(firstDebt.arrearsInterestCents).toBe(21_500_000);
    expect(first.report.totalInterestExpenseCents).toBe(37_500_000);
    expect(first.state.organizations.find((item) => item.id === 'frontier-development-bank')!.cashCents)
      .toBe(openingLenderCash + 10_000_000);
    expect(first.report.entityCashBridges.find((item) => item.organizationId === 'nodeworks')!.interestPaidCents)
      .toBe(10_000_000);
    expect(first.report.entityCashBridges.find((item) => item.organizationId === 'frontier-development-bank')!.interestIncomeCents)
      .toBe(10_000_000);

    const cureInput = {
      ...first.state,
      organizations: first.state.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: 100_000_000 as typeof item.cashCents } : item),
    };
    const cured = advanceQuarter(cureInput);
    expect(cured.ok).toBe(true);
    if (cured.ok) {
      const curedDebt = cured.state.debts.find((item) => item.id === firstDebt.id)!;
      const cureLine = cured.report.debtInterestService?.find((item) => item.debtId === firstDebt.id);
      if (!cureLine) throw new Error('Missing expected debt interest service line');
      expect(cureLine.openingInterestArrearsCents).toBe(21_500_000);
      expect(cureLine.interestPaidCents).toBe(53_000_000);
      expect(curedDebt.arrearsInterestCents).toBe(0);
      expect(curedDebt.overdueQuarters).toBe(0);
      expect(curedDebt.paymentStatus).toBe('current');
    }

    const second = advanceQuarter(first.state);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const secondInterest = second.report.debtInterestService?.find((item) => item.debtId === firstDebt.id);
    if (!secondInterest) throw new Error('Missing expected debt interest service line');
    expect(secondInterest.openingInterestArrearsCents).toBe(21_500_000);
    expect(secondInterest.accruedInterestCents).toBe(31_500_000);
    expect(secondInterest.interestPaidCents).toBe(0);
    expect(secondInterest.closingInterestArrearsCents).toBe(53_000_000);
    expect(second.report.totalInterestExpenseCents).toBe(37_500_000);
    expect(second.state.organizations.find((item) => item.id === 'frontier-development-bank')!.cashCents)
      .toBe(openingLenderCash + 10_000_000);
    expect(second.state.debts.find((item) => item.id === firstDebt.id)?.paymentStatus).toBe('defaulted');
    const blockedCredit = advanceQuarter(second.state, { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 100_000_000, termQuarters: 4,
    }] });
    expect(blockedCredit.ok).toBe(false);
    if (!blockedCredit.ok) expect(blockedCredit.issues.some((item) => item.code === 'command.covenant_borrowing_restricted')).toBe(true);
    expect(validateGameState(second.state)).toEqual([]);
  });

  it('services interest before principal and keeps unpaid interest out of principal balances', () => {
    const state = initializeGame();
    state.organizations = state.organizations.map((item) => item.id === 'nodeworks'
      ? { ...item, cashCents: 40_000_000 as typeof item.cashCents } : item);
    state.operatingCompanies = state.operatingCompanies.map((company) => ({
      ...company, deliveredWorkloadMW: 0,
      cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
        networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
    }));
    state.debts = [...state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
      ? { ...debt, scheduledPrincipalCentsPerQuarter: 20_000_000 as typeof debt.principalCents } : debt), {
      id: 'nodeworks-secondary-interest-debt', borrowerId: 'nodeworks', lenderId: 'frontier-development-bank',
      principalCents: 100_000_000 as typeof state.debts[number]['principalCents'], quarterlyInterestRate: 0.02,
    }];
    state.organizations = state.organizations.map((item) => item.id === 'nodeworks'
      ? { ...item, debtCents: 1_500_000_000 as typeof item.debtCents } : item);
    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const debt = result.state.debts.find((item) => item.id === 'nodeworks-infrastructure-debt')!;
    const interest = result.report.debtInterestService?.find((item) => item.debtId === debt.id);
    if (!interest) throw new Error('Missing expected debt interest service line');
    expect(interest.interestPaidCents).toBe(31_500_000);
    expect(interest.closingInterestArrearsCents).toBe(0);
    expect(debt.principalCents).toBe(1_400_000_000);
    expect(debt.arrearsPrincipalCents).toBe(20_000_000);
    expect(debt.arrearsInterestCents).toBe(0);
    expect(result.report.debtRepayments?.some((item) => item.debtId === debt.id) ?? false).toBe(false);
    const bridge = result.report.entityCashBridges.find((item) => item.organizationId === 'nodeworks')!;
    expect(bridge.interestExpenseCents).toBe(33_500_000);
    expect(bridge.interestPaidCents).toBe(31_500_000);
    expect(bridge.closingCashCents).toBe(8_500_000);
    const secondaryDebt = result.state.debts.find((item) => item.id === 'nodeworks-secondary-interest-debt')!;
    const secondaryInterest = result.report.debtInterestService?.find((item) => item.debtId === secondaryDebt.id);
    if (!secondaryInterest) throw new Error('Missing expected debt interest service line');
    expect(secondaryInterest.interestPaidCents).toBe(0);
    expect(secondaryInterest.closingInterestArrearsCents).toBe(2_000_000);
    expect(secondaryDebt.arrearsInterestCents).toBe(2_000_000);
  });

  it('services affordable debts in ledger order without falsely defaulting every facility of the borrower', () => {
    const state = initializeGame();
    state.debts = state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
      ? { ...debt, scheduledPrincipalCentsPerQuarter: 30_000_000 as typeof debt.principalCents }
      : debt);
    state.debts.push({
      id: 'nodeworks-secondary-debt',
      borrowerId: 'nodeworks',
      lenderId: 'frontier-development-bank',
      principalCents: 100_000_000 as typeof state.debts[number]['principalCents'],
      quarterlyInterestRate: 0.02,
      scheduledPrincipalCentsPerQuarter: 300_000_000 as typeof state.debts[number]['principalCents'],
    });
    state.organizations = state.organizations.map((organization) => organization.id === 'nodeworks'
      ? { ...organization, cashCents: 80_000_000 as typeof organization.cashCents,
          debtCents: 1_500_000_000 as typeof organization.debtCents }
      : organization);
    state.operatingCompanies = state.operatingCompanies.map((company) => ({
      ...company, deliveredWorkloadMW: 0,
      cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
        networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
    }));

    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const firstDebt = result.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')!;
    const secondDebt = result.state.debts.find((debt) => debt.id === 'nodeworks-secondary-debt')!;
    expect(firstDebt.principalCents).toBe(1_370_000_000);
    expect(firstDebt.paymentStatus).toBe('current');
    expect(secondDebt.principalCents).toBe(100_000_000);
    expect(secondDebt.arrearsPrincipalCents).toBe(100_000_000);
    expect(secondDebt.paymentStatus).toBe('overdue');
    expect(result.report.debtRepayments).toContainEqual({
      debtId: 'nodeworks-infrastructure-debt', borrowerId: 'nodeworks',
      lenderId: 'frontier-development-bank', principalCents: 30_000_000, repaymentType: 'scheduled',
    });
    expect(result.report.debtArrears?.map((line) => line.debtId)).toEqual(['nodeworks-secondary-debt']);
    expect(validateGameState(result.state)).toEqual([]);
  });

  it('rejects overpayment, duplicate repayment and insufficient borrower cash atomically', () => {
    const state = initializeGame();
    const before = JSON.stringify(state);
    const overPrincipal = advanceQuarter(state, {
      debtRepayments: [{ debtId: 'nodeworks-infrastructure-debt', principalCents: 1_500_000_000 }],
    });
    expect(overPrincipal.ok).toBe(false);
    if (overPrincipal.ok) return;
    expect(overPrincipal.issues.some((item) => item.code === 'command.debt_repayment_exceeds_principal')).toBe(true);

    const duplicate = advanceQuarter(state, {
      debtRepayments: [
        { debtId: 'meridian-revolver', principalCents: 100_000_000 },
        { debtId: 'meridian-revolver', principalCents: 100_000_000 },
      ],
    });
    expect(duplicate.ok).toBe(false);
    if (duplicate.ok) return;
    expect(duplicate.issues.some((item) => item.code === 'command.debt_repayment_duplicate')).toBe(true);

    const insufficient = advanceQuarter(state, {
      debtRepayments: [{ debtId: 'nodeworks-infrastructure-debt', principalCents: 500_000_000 }],
    });
    expect(insufficient.ok).toBe(false);
    if (insufficient.ok) return;
    expect(insufficient.issues.some((item) => item.code === 'command.debt_repayment_insufficient_cash')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('committed credit facility drawdowns', () => {
  it("draws against Meridian's revolver and credits only the legal borrower", () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      debtDrawdowns: [{ debtId: 'meridian-revolver', principalCents: 200_000_000 }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const debt = result.state.debts.find((item) => item.id === 'meridian-revolver')!;
    const meridian = result.state.organizations.find((item) => item.id === 'meridian-group')!;
    const nodeworks = result.state.organizations.find((item) => item.id === 'nodeworks')!;
    const bridge = result.report.entityCashBridges.find((item) => item.organizationId === 'meridian-group')!;
    const bank = result.state.organizations.find((item) => item.id === 'northstar-commercial-bank')!;
    const bankBridge = result.report.entityCashBridges.find((item) => item.organizationId === 'northstar-commercial-bank')!;
    const bankLendingPolicy = result.state.lenders.find((item) => item.organizationId === 'northstar-commercial-bank')!;
    expect(debt.principalCents).toBe(500_000_000);
    expect(meridian.debtCents).toBe(500_000_000);
    expect(meridian.cashCents).toBe(1_594_000_000);
    expect(nodeworks.cashCents).toBe(639_616_000);
    expect(bank.cashCents).toBe(bankBridge.closingCashCents);
    expect(bank.cashCents).toBe(2_306_000_000);
    expect(bankLendingPolicy.availableCapacityCents).toBe(1_000_000_000);
    expect(bridge.interestExpenseCents).toBe(6_000_000);
    expect(bridge.financingCashFlowCents).toBe(200_000_000);
    expect(bankBridge.financingCashFlowCents).toBe(-200_000_000);
    expect(result.report.debtDrawdowns).toEqual([{
      debtId: 'meridian-revolver', borrowerId: 'meridian-group',
      lenderId: 'northstar-commercial-bank', principalCents: 200_000_000,
    }]);
  });

  it('rejects a drawdown when the named lender has insufficient lending capacity', () => {
    const opening = initializeGame();
    const state = {
      ...opening,
      lenders: opening.lenders.map((lender) => lender.organizationId === 'northstar-commercial-bank'
        ? { ...lender, availableCapacityCents: moneyFromCents(0) } : lender),
    };
    const result = advanceQuarter(state, {
      debtDrawdowns: [{ debtId: 'meridian-revolver', principalCents: 100_000_000 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.lender_capacity_insufficient')).toBe(true);
  });

  it('rejects a drawdown when the named lender lacks cash liquidity', () => {
    const opening = initializeGame();
    const state = {
      ...opening,
      organizations: opening.organizations.map((organization) => organization.id === 'northstar-commercial-bank'
        ? { ...organization, cashCents: moneyFromCents(0) } : organization),
    };
    const result = advanceQuarter(state, {
      debtDrawdowns: [{ debtId: 'meridian-revolver', principalCents: 100_000_000 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.lender_capacity_insufficient')).toBe(true);
  });

  it('rejects a drawdown above the committed limit and leaves the quarter untouched', () => {
    const state = initializeGame();
    const before = JSON.stringify(state);
    const result = advanceQuarter(state, {
      debtDrawdowns: [{ debtId: 'meridian-revolver', principalCents: 600_000_000 }],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((item) => item.code === 'command.debt_facility_limit_exceeded')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('does not allow a term loan without a committed facility limit to be drawn again', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      debtDrawdowns: [{ debtId: 'nodeworks-infrastructure-debt', principalCents: 10_000_000 }],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((item) => item.code === 'command.debt_not_revolving_facility')).toBe(true);
  });
});

describe('atomic quarter transition', () => {
  it('commits one quarter and applies entity cash bridges without merging legal entities', () => {
    const state = initializeGame();
    const result = advanceQuarter(state);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.quarter).toBe(1);
    expect(result.state.quarter).toBe(2);
    expect(result.state.organizations.find((item) => item.id === 'nodeworks')!.cashCents).toBe(639_616_000);
    expect(result.state.organizations.find((item) => item.id === 'meridian-group')!.cashCents).toBe(1_394_000_000);
    expect(state.quarter).toBe(1);
    expect(state.organizations.find((item) => item.id === 'nodeworks')!.cashCents).toBe(420_000_000);
  });

  it('accepts a workload decision and resolves revenue from delivered workload', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      workloadDecisions: [{ companyId: 'nodeworks', desiredWorkloadMW: 10 }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.companies[0]!.operations.deliveredWorkloadMW).toBe(10);
    expect(result.report.companies[0]!.operations.revenueCents).toBe(505_000_000);
    expect(result.state.operatingCompanies[0]!.deliveredWorkloadMW).toBe(10);
  });

  it('opens a renewal window and applies accepted price, guaranteed volume and term next quarter', () => {
    const first = advanceQuarter(initializeGame());
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.report.contractsInRenewalWindow).toEqual([]);
    const state = first.state;
    const renewal = advanceQuarter(state, { contractRenewals: [{
      contractId: 'asterion-contract-a', offeredPriceCentsPerMWQuarter: 53_000_000,
      offeredWorkloadMW: 8, termQuarters: 4,
    }] });
    expect(renewal.ok).toBe(true);
    if (!renewal.ok) return;
    expect(renewal.report.contractsInRenewalWindow).toContain('asterion-contract-a');
    expect(renewal.report.contractRenewals?.[0]).toEqual(expect.objectContaining({ status: 'accepted', termQuarters: 4 }));
    const contract = renewal.state.operatingCompanies[0]!.contracts.find((item) => item.id === 'asterion-contract-a')!;
    expect(contract.priceCentsPerMWQuarter).toBe(53_000_000);
    expect(contract.termEndQuarter).toBe(6);
    expect(contract.minimumWorkloadMW).toBe(8);
  });

  it("counters an excessive renewal price and rejects a volume below the customer's private minimum", () => {
    const first = advanceQuarter(initializeGame());
    if (!first.ok) return;
    const counter = advanceQuarter(first.state, { contractRenewals: [{
      contractId: 'asterion-contract-a', offeredPriceCentsPerMWQuarter: 56_000_000,
      offeredWorkloadMW: 8, termQuarters: 4,
    }] });
    expect(counter.ok).toBe(true);
    if (!counter.ok) return;
    const currentCustomerThreshold = first.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!.hiddenMetrics['renewalMaxPrice:asterion-contract-a']!;
    expect(counter.report.contractRenewals?.[0]).toEqual(expect.objectContaining({
      status: 'countered', counterPriceCents: Math.round(currentCustomerThreshold),
    }));
    const lowVolume = advanceQuarter(first.state, { contractRenewals: [{
      contractId: 'asterion-contract-a', offeredPriceCentsPerMWQuarter: 51_000_000,
      offeredWorkloadMW: 7, termQuarters: 4,
    }] });
    expect(lowVolume.ok).toBe(true);
    if (!lowVolume.ok) return;
    expect(lowVolume.report.contractRenewals?.[0]?.status).toBe('rejected');
  });

  it('connects a rival renewal win to contract expiry, lost guaranteed revenue and customer reallocation', () => {
    let state = initializeGame(2035);
    const first = advanceQuarter(state);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = first.state;

    const renewA = advanceQuarter(state, { contractRenewals: [{
      contractId: 'asterion-contract-a', offeredPriceCentsPerMWQuarter: 53_000_000,
      offeredWorkloadMW: 8, termQuarters: 4,
    }] });
    expect(renewA.ok).toBe(true);
    if (!renewA.ok) return;
    expect(renewA.report.contractRenewals?.[0]?.status).toBe('accepted');
    state = {
      ...renewA.state,
      actors: renewA.state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
        ? { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, effectiveCapacityMW: 30, effectiveCapacityMinMW: 28, effectiveCapacityMaxMW: 32 } }
        : actor),
    };

    const loseB = advanceQuarter(state, { contractRenewals: [{
      contractId: 'asterion-contract-b', offeredPriceCentsPerMWQuarter: 48_500_000,
      offeredWorkloadMW: 5, termQuarters: 4,
    }] });
    expect(loseB.ok).toBe(true);
    if (!loseB.ok) return;
    expect(loseB.report.contractRenewals?.[0]).toEqual(expect.objectContaining({
      status: 'rejected', competitorBidAvailable: true, competitorProviderId: 'kestrel-compute',
    }));
    state = loseB.state;

    let finalQuarter: ReturnType<typeof advanceQuarter> | undefined;
    while (state.quarter <= 5) {
      finalQuarter = advanceQuarter(state);
      expect(finalQuarter.ok).toBe(true);
      if (!finalQuarter.ok) return;
      state = finalQuarter.state;
    }

    expect(finalQuarter?.ok && finalQuarter.report.actorActions?.some((action) => action.kind === 'contract-expired')).toBe(true);
    expect(finalQuarter?.ok && finalQuarter.report.actorActions?.some((action) => action.kind === 'customer-allocation')).toBe(true);
    const asterion = state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    expect(asterion.hiddenMetrics.nodeworksContractMW).toBe(8);
    expect(asterion.hiddenMetrics.kestrelContractMW).toBe(15);
    const flexibleDemandMW = Math.max(0, (asterion.hiddenMetrics.demandMW ?? 0) - 8 - 15);
    expect(asterion.hiddenMetrics.flexibleDemandMW).toBeCloseTo(flexibleDemandMW, 8);
    expect((asterion.hiddenMetrics.nodeworksFlexibleMW ?? 0) + (asterion.hiddenMetrics.kestrelFlexibleMW ?? 0) + (asterion.hiddenMetrics.otherFlexibleMW ?? 0))
      .toBeCloseTo(flexibleDemandMW, 8);
    expect(state.operatingCompanies[0]!.contracts.some((contract) => contract.id === 'asterion-contract-a')).toBe(true);
    expect(state.operatingCompanies[0]!.contracts.some((contract) => contract.id === 'asterion-contract-b')).toBe(false);

    const nextQuarter = buildQuarterReport(state);
    const nextFulfilled = nextQuarter.companies[0]!.operations.fulfilledContracts;
    expect(nextFulfilled.some((line) => line.contractId === 'asterion-contract-a')).toBe(true);
    expect(nextFulfilled.some((line) => line.contractId === 'asterion-contract-b')).toBe(false);
    expect(state.playerIntelligence.some((item) => item.metric === 'contractRenewalRisk:asterion-contract-b')).toBe(false);
  });

  it('lets Kestrel submit a confidential renewal bid when it has enough spare capacity', () => {
    let state = initializeGame(2035);
    state.actors = state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
      ? { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, effectiveCapacityMW: 30, effectiveCapacityMinMW: 28, effectiveCapacityMaxMW: 32 } }
      : actor);
    const first = advanceQuarter(state);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = advanceQuarter(first.state);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    state = second.state;
    expect(state.quarter).toBe(3);
    const renewal = advanceQuarter(state, { contractRenewals: [{
      contractId: 'asterion-contract-b', offeredPriceCentsPerMWQuarter: 48_000_000,
      offeredWorkloadMW: 5, termQuarters: 4,
    }] });
    expect(renewal.ok).toBe(true);
    if (!renewal.ok) return;
    expect(renewal.report.contractRenewals?.[0]).toEqual(expect.objectContaining({
      status: 'rejected', competitorBidAvailable: true, competitorProviderId: 'kestrel-compute',
    }));
    expect(renewal.report.contractRenewals?.[0]?.message).not.toMatch(/\\d/);
    expect(renewal.state.operatingCompanies[0]!.contracts.find((item) => item.id === 'asterion-contract-b')!.termEndQuarter).toBe(5);
  });

  it('lets a rival bid using flexible capacity it can reallocate', () => {
    const first = advanceQuarter(initializeGame(2035));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    let state = first.state;
    const kestrel = state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
    const customer = state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    const workload = kestrel.hiddenMetrics.currentWorkloadMW ?? kestrel.hiddenMetrics.deliveredWorkloadMaxMW ?? 0;
    const flexibleMW = customer.hiddenMetrics.kestrelFlexibleMW ?? 0;
    const fixedWorkload = Math.max(0, workload - flexibleMW);
    expect(flexibleMW).toBeGreaterThan(0.25);
    state = {
      ...state,
      actors: state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
        ? { ...actor, hiddenMetrics: {
          ...actor.hiddenMetrics, effectiveCapacityMW: fixedWorkload + 8.25,
          effectiveCapacityMinMW: fixedWorkload + 8, effectiveCapacityMaxMW: fixedWorkload + 8.5,
        } }
        : actor),
    };
    expect((state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!.hiddenMetrics.effectiveCapacityMW! - workload))
      .toBeLessThan(8);

    const result = advanceQuarter(state, { contractRenewals: [{
      contractId: 'asterion-contract-a', offeredPriceCentsPerMWQuarter: 53_000_000,
      offeredWorkloadMW: 8, termQuarters: 4,
    }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.contractRenewals?.[0]).toEqual(expect.objectContaining({
      status: 'rejected', competitorBidAvailable: true, competitorProviderId: 'kestrel-compute',
    }));
  });

  it('does not let a rival bid for a fixed contract beyond its spare capacity', () => {
    const first = advanceQuarter(initializeGame(2035));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const result = advanceQuarter(first.state, { contractRenewals: [{
      contractId: 'asterion-contract-a', offeredPriceCentsPerMWQuarter: 53_000_000,
      offeredWorkloadMW: 8, termQuarters: 4,
    }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.contractRenewals?.[0]?.status).toBe('accepted');
    expect(result.report.contractRenewals?.[0]?.competitorBidAvailable).not.toBe(true);
  });

  it('expires an unrenewed fixed contract and reallocates its guaranteed volume', () => {
    let state = initializeGame();
    let lastReport: ReturnType<typeof advanceQuarter> | undefined;
    for (let quarter = 0; quarter < 4; quarter += 1) {
      lastReport = advanceQuarter(state);
      expect(lastReport.ok).toBe(true);
      if (!lastReport.ok) return;
      state = lastReport.state;
    }
    expect(state.quarter).toBe(5);
    expect(state.operatingCompanies[0]!.contracts.some((item) => item.id === 'asterion-contract-a')).toBe(false);
    const asterion = state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    expect(asterion.hiddenMetrics.nodeworksContractMW).toBe(5);
    expect(lastReport?.ok && lastReport.report.actorActions?.some((action) => action.kind === 'contract-expired')).toBe(true);
  });

  it('accepts a competitive flexible-contract price offer effective next quarter', () => {
    const state = initializeGame();
    const originalPrice = state.operatingCompanies[0]!.contracts.find((item) => item.id === 'flexible-workload')!.priceCentsPerMWQuarter;
    const result = advanceQuarter(state, {
      contractOffers: [{ contractId: 'flexible-workload', offeredPriceCentsPerMWQuarter: 43_000_000 }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.companies[0]!.operations.revenueCents).toBe(816_500_000);
    expect(result.report.contractNegotiations).toEqual([expect.objectContaining({
      contractId: 'flexible-workload', status: 'accepted', offeredPriceCents: 43_000_000,
    })]);
    expect(originalPrice).toBe(41_500_000);
    expect(result.state.operatingCompanies[0]!.contracts.find((item) => item.id === 'flexible-workload')!.priceCentsPerMWQuarter).toBe(43_000_000);
  });

  it('returns a customer counteroffer without silently changing contract terms', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      contractOffers: [{ contractId: 'flexible-workload', offeredPriceCentsPerMWQuarter: 47_000_000 }],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.contractNegotiations?.[0]).toEqual(expect.objectContaining({
      status: 'countered', counterPriceCents: 44_000_000,
    }));
    expect(result.state.operatingCompanies[0]!.contracts.find((item) => item.id === 'flexible-workload')!.priceCentsPerMWQuarter).toBe(41_500_000);
  });

  it('rejects an uncompetitive contract offer and validates duplicate or fixed-contract offers atomically', () => {
    const state = initializeGame();
    const before = JSON.stringify(state);
    const result = advanceQuarter(state, {
      contractOffers: [
        { contractId: 'flexible-workload', offeredPriceCentsPerMWQuarter: 60_000_000 },
        { contractId: 'asterion-contract-a', offeredPriceCentsPerMWQuarter: 40_000_000 },
        { contractId: 'flexible-workload', offeredPriceCentsPerMWQuarter: 42_000_000 },
      ],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((item) => item.code === 'command.contract_not_flexible')).toBe(true);
    expect(result.issues.some((item) => item.code === 'command.contract_offer_duplicate')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('rejects invalid commands atomically and leaves the original state unchanged', () => {
    const state = initializeGame();
    const before = JSON.stringify(state);
    const result = advanceQuarter(state, {
      workloadDecisions: [{ companyId: 'nodeworks', desiredWorkloadMW: 99 }],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0]!.code).toBe('command.workload_out_of_range');
    expect(JSON.stringify(state)).toBe(before);
  });

  it('rejects duplicate decisions for the same company', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      workloadDecisions: [
        { companyId: 'nodeworks', desiredWorkloadMW: 10 },
        { companyId: 'nodeworks', desiredWorkloadMW: 12 },
      ],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((item) => item.code === 'command.workload_duplicate')).toBe(true);
    expect(state.quarter).toBe(1);
  });
});


describe('lender-originated credit market', () => {
  it('accepts a lender offer and books cash and debt only to the named borrower', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, { acceptLoanOffers: [{ offerId: 'northstar-nodeworks-q1' }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const nodeworks = result.state.organizations.find((item) => item.id === 'nodeworks')!;
    const meridian = result.state.organizations.find((item) => item.id === 'meridian-group')!;
    const northstar = result.state.organizations.find((item) => item.id === 'northstar-commercial-bank')!;
    expect(nodeworks.cashCents).toBe(839_616_000);
    expect(nodeworks.debtCents).toBe(1_600_000_000);
    expect(meridian.cashCents).toBe(1_394_000_000);
    expect(meridian.debtCents).toBe(300_000_000);
    expect(northstar.cashCents).toBe(2_306_000_000);
    expect(result.state.lenders.find((item) => item.organizationId === northstar.id)!.availableCapacityCents).toBe(1_000_000_000);
    expect(result.state.loanOffers.find((item) => item.id === 'northstar-nodeworks-q1')!.status).toBe('accepted');
    expect(result.report.loanAcceptances).toEqual([expect.objectContaining({
      offerId: 'northstar-nodeworks-q1', borrowerId: 'nodeworks', principalCents: 200_000_000,
    })]);
    expect(validateGameState(result.state)).toEqual([]);

    const nextReport = buildQuarterReport(result.state);
    const nextNodeworksBridge = nextReport.entityCashBridges.find((item) => item.organizationId === 'nodeworks')!;
    expect(nextNodeworksBridge.interestExpenseCents).toBe(37_100_000);
  });

  it('rejects expired, unavailable, duplicate and over-capacity loan acceptances atomically', () => {
    const expired = initializeGame();
    expired.quarter = 3;
    const expiredResult = advanceQuarter(expired, { acceptLoanOffers: [{ offerId: 'northstar-nodeworks-q1' }] });
    expect(expiredResult.ok).toBe(false);
    if (!expiredResult.ok) expect(expiredResult.issues.some((item) => item.code === 'command.loan_offer_expired')).toBe(true);

    const duplicate = initializeGame();
    const duplicateResult = advanceQuarter(duplicate, { acceptLoanOffers: [
      { offerId: 'northstar-nodeworks-q1' }, { offerId: 'northstar-nodeworks-q1' },
    ] });
    expect(duplicateResult.ok).toBe(false);
    if (!duplicateResult.ok) expect(duplicateResult.issues.some((item) => item.code === 'command.loan_offer_duplicate')).toBe(true);

    const constrained = initializeGame();
    constrained.lenders = constrained.lenders.map((item) => item.organizationId === 'northstar-commercial-bank'
      ? { ...item, availableCapacityCents: moneyFromCents(100_000_000) } : item);
    const before = JSON.stringify(constrained);
    const capacityResult = advanceQuarter(constrained, { acceptLoanOffers: [{ offerId: 'northstar-nodeworks-q1' }] });
    expect(capacityResult.ok).toBe(false);
    if (!capacityResult.ok) expect(capacityResult.issues.some((item) => item.code === 'command.lender_capacity_insufficient')).toBe(true);
    expect(JSON.stringify(constrained)).toBe(before);
  });

  it('expires unaccepted offers after their final valid quarter', () => {
    const state = initializeGame();
    state.quarter = 2;
    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.loanOffers.find((item) => item.id === 'northstar-nodeworks-q1')!.status).toBe('expired');
    expect(result.state.loanOffers.find((item) => item.id === 'frontier-meridian-q1')!.status).toBe('expired');
  });
});

describe('strategic initiatives and project lifecycle', () => {
  it('launches initiatives using leadership capacity and holding-company cash', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, {
      launchInitiatives: ['capacity-expansion-phase-i', 'secure-equipment-allocation'],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.leadershipCapacity).toBe(4);
    expect(result.report.leadershipCommitted).toBe(3);
    expect(result.report.projectsLaunched).toEqual([
      'capacity-expansion-phase-i',
      'secure-equipment-allocation',
    ]);
    expect(result.state.projects).toHaveLength(2);
    expect(result.state.equipmentOrders).toEqual([{
      id: 'nodeworks-equipment-q1', buyerId: 'nodeworks', quantityMWEquivalent: 6,
      placedQuarter: 1, deliveryQuarter: 3, status: 'reserved',
    }]);
    expect(result.state.projects[0]!.remainingQuarters).toBe(3);
    expect(result.state.organizations.find((item) => item.id === 'meridian-group')!.cashCents)
      .toBe(1_074_000_000);
    const holdingBridge = result.report.entityCashBridges.find((item) => item.organizationId === 'meridian-group')!;
    expect(holdingBridge.investmentCashFlowCents).toBe(-320_000_000);
    expect(holdingBridge.closingCashCents).toBe(result.state.organizations.find((item) => item.id === 'meridian-group')!.cashCents);
    expect(state.projects).toHaveLength(0);
  });

  it('rejects an equipment reservation when the supplier delivery window is already committed', () => {
    const state = initializeGame();
    state.equipmentOrders = [{
      id: 'kestrel-equipment-q1', buyerId: 'kestrel-compute', quantityMWEquivalent: 8,
      placedQuarter: 1, deliveryQuarter: 3, status: 'reserved',
    }];
    const before = JSON.stringify(state);
    const result = advanceQuarter(state, { launchInitiatives: ['secure-equipment-allocation'] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((item) => item.code === 'command.equipment_allocation_unavailable')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('rejects a portfolio that exceeds executive leadership capacity', () => {
    const state = initializeGame();
    const before = JSON.stringify(state);
    const result = advanceQuarter(state, {
      launchInitiatives: [
        'capacity-expansion-phase-i',
        'negotiate-firm-power',
        'resilience-security-program',
      ],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((item) => item.code === 'command.leadership_exceeded')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('progresses projects automatically and applies effects only on completion', () => {
    let state = initializeGame();
    const launch = advanceQuarter(state, { launchInitiatives: ['resilience-security-program'] });
    expect(launch.ok).toBe(true);
    if (!launch.ok) return;
    state = launch.state;
    expect(state.operatingCompanies[0]!.capacity.reliability).toBe(0.985);
    expect(state.projects[0]!.remainingQuarters).toBe(2);

    const second = advanceQuarter(state);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    state = second.state;
    expect(state.projects[0]!.remainingQuarters).toBe(1);
    expect(state.operatingCompanies[0]!.capacity.reliability).toBe(0.985);

    const third = advanceQuarter(state);
    expect(third.ok).toBe(true);
    if (!third.ok) return;
    expect(third.report.projectsCompleted).toEqual(['resilience-security-program']);
    expect(third.state.projects[0]!.remainingQuarters).toBe(0);
    expect(third.state.operatingCompanies[0]!.capacity.reliability).toBeCloseTo(0.99, 8);
  });

  it('rejects unknown and already-active initiatives', () => {
    const first = advanceQuarter(initializeGame(), {
      launchInitiatives: ['commission-market-study'],
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = advanceQuarter(first.state, {
      launchInitiatives: ['commission-market-study', 'not-a-real-project'],
    });
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.issues.some((item) => item.code === 'command.initiative_already_active')).toBe(true);
    expect(second.issues.some((item) => item.code === 'command.initiative_unknown')).toBe(true);
  });
});


describe('autonomous world simulation', () => {
  it('lets Asterion grow demand and Solara reprice a constrained energy market', () => {
    const result = advanceQuarter(initializeGame(2035));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const asterion = result.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    expect(asterion.hiddenMetrics.demandMW).toBeGreaterThan(28);
    expect(asterion.hiddenMetrics.flexibleDemandMW).toBeGreaterThan(5);
    expect(result.state.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh).toBeGreaterThan(7_200);
    expect(result.report.actorActions?.some((action) => action.actorId === 'asterion-ai')).toBe(true);
    expect(result.report.actorActions?.some((action) => action.actorId === 'solara-grid')).toBe(true);
  });


  it('makes Kestrel compete for the same scarce firm-power headroom as NodeWorks', () => {
    const state = initializeGame();
    state.actors = state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
      ? { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, expansionPipelineQuarters: 1, expansionOrderPlacedQuarter: 1 } }
      : actor);

    state.equipmentOrders.push({ id: 'kestrel-equipment-q1', buyerId: 'kestrel-compute', quantityMWEquivalent: 2, placedQuarter: 1, deliveryQuarter: 1, status: 'delivered' });
    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const kestrel = result.state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
    expect(kestrel.hiddenMetrics.effectiveCapacityMinMW).toBe(24);
    expect(kestrel.hiddenMetrics.expansionPipelineQuarters).toBe(0);
    expect(result.state.regionalMarkets[0]!.immediateFirmPowerHeadroomMW).toBe(0);
    expect(result.state.regionalMarkets[0]!.committedPowerMW).toBe(60);
    expect(result.report.actorActions?.some((action) =>
      action.actorId === 'kestrel-compute' && action.kind === 'capacity-expansion-completed')).toBe(true);
  });

  it('delays a completed rival build when the player has committed the remaining firm power', () => {
    const state = initializeGame();
    state.actors = state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
      ? { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, expansionPipelineQuarters: 1, expansionOrderPlacedQuarter: 1 } }
      : actor);
    state.equipmentOrders.push({ id: 'kestrel-equipment-q1', buyerId: 'kestrel-compute', quantityMWEquivalent: 2, placedQuarter: 1, deliveryQuarter: 1, status: 'delivered' });
    state.regionalMarkets = state.regionalMarkets.map((market) => ({
      ...market,
      immediateFirmPowerHeadroomMW: 0,
    }));

    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const kestrel = result.state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
    expect(kestrel.hiddenMetrics.effectiveCapacityMinMW).toBe(22);
    expect(kestrel.hiddenMetrics.expansionPipelineQuarters).toBe(1);
    expect(result.state.regionalMarkets[0]!.committedPowerMW).toBe(58);
    expect(result.report.actorActions?.some((action) =>
      action.actorId === 'kestrel-compute' && action.kind === 'capacity-expansion-delayed')).toBe(true);
  });

  it('reallocates only flexible Asterion demand using price, reliability, capacity and concentration', () => {
    const result = advanceQuarter(initializeGame(2035));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const asterion = result.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    const allocationTotal = (asterion.hiddenMetrics.nodeworksFlexibleMW ?? 0) + (asterion.hiddenMetrics.kestrelFlexibleMW ?? 0) + (asterion.hiddenMetrics.otherFlexibleMW ?? 0);
    const flexibleDemand = asterion.hiddenMetrics.flexibleDemandMW ?? 0;
    expect(allocationTotal).toBeCloseTo(flexibleDemand, 8);
    expect(asterion.hiddenMetrics.nodeworksFlexibleMW).toBeGreaterThan(0);
    expect(asterion.hiddenMetrics.kestrelFlexibleMW).toBeGreaterThan(0);
    expect(asterion.hiddenMetrics.otherFlexibleMW).toBeGreaterThan(0);
    expect(asterion.hiddenMetrics.nodeworksFlexibleMW).toBeLessThanOrEqual(6.7);
    expect(result.state.operatingCompanies[0]!.contracts.find((contract) => contract.flexibility === 'contracted')!.workloadMW).toBe(8);
    expect(result.state.operatingCompanies[0]!.contracts.find((contract) => contract.id === 'flexible-workload')!.workloadMW).toBeCloseTo(asterion.hiddenMetrics.nodeworksFlexibleMW!, 8);
    expect(result.state.operatingCompanies[0]!.deliveredWorkloadMW).toBeCloseTo(Math.min(17, 13 + asterion.hiddenMetrics.nodeworksFlexibleMW!), 8);
    expect(result.report.actorActions?.some((action) => action.kind === 'customer-allocation')).toBe(true);

    // The rebalanced contract is recognised in the following quarter's
    // operating report, not retroactively in the quarter just resolved.
    const nextQuarterReport = buildQuarterReport(result.state);
    expect(nextQuarterReport.quarter).toBe(2);
    expect(nextQuarterReport.companies[0]!.operations.deliveredWorkloadMW)
      .toBeCloseTo(result.state.operatingCompanies[0]!.deliveredWorkloadMW, 8);
    expect(nextQuarterReport.companies[0]!.operations.revenueCents).toBeLessThan(816_500_000);
    const openingContribution = buildQuarterReport(initializeGame(2035))
      .companies[0]!.operations.operatingCashContributionCents;
    expect(nextQuarterReport.companies[0]!.operations.operatingCashContributionCents)
      .toBeLessThan(openingContribution);
  });


  it('lets Kestrel reprice against NodeWorks and makes the new offer affect Asterion allocation', () => {
    const state = initializeGame(2035);
    const kestrelBefore = state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
    const originalPrice = kestrelBefore.hiddenMetrics.priceCentsPerMWQuarter!;
    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const kestrelAfter = result.state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
    const asterion = result.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    expect(kestrelAfter.hiddenMetrics.priceCentsPerMWQuarter).not.toBe(originalPrice);
    expect(result.report.actorActions?.some((action) =>
      action.actorId === 'kestrel-compute' && action.kind === 'competitor-commercial-terms')).toBe(true);
    expect(asterion.hiddenMetrics.kestrelFlexibleMW).toBeGreaterThan(0);
    expect(asterion.hiddenMetrics.nodeworksFlexibleMW).toBeGreaterThan(0);
    const publicAction = result.report.actorActions?.find((action) => action.kind === 'competitor-commercial-terms');
    expect(publicAction?.summary).not.toMatch(/[0-9]/);
  });

  it('rewards cheaper and more reliable suppliers with a larger flexible-demand share', () => {
    const allocate = (price: number, reliability: number) => {
      const state = initializeGame(2035);
      state.actors = state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
        ? { ...actor, hiddenMetrics: {
          ...actor.hiddenMetrics,
          effectiveCapacityMW: 24,
          currentWorkloadMW: 21,
          priceCentsPerMWQuarter: price,
          reliability,
        } }
        : actor);
      return advanceAutonomousActors(state).state.actors
        .find((actor) => actor.organizationId === 'asterion-ai')!.hiddenMetrics.kestrelFlexibleMW!;
    };

    const baseline = allocate(40_500_000, 0.975);
    const cheaper = allocate(38_000_000, 0.975);
    const moreExpensive = allocate(44_000_000, 0.975);
    const moreReliable = allocate(40_500_000, 0.99);
    const lessReliable = allocate(40_500_000, 0.94);

    expect(cheaper).toBeGreaterThan(baseline);
    expect(moreExpensive).toBeLessThan(baseline);
    expect(moreReliable).toBeGreaterThan(baseline);
    expect(lessReliable).toBeLessThan(baseline);
  });

  it('makes a capacity-constrained Kestrel protect price rather than chase volume', () => {
    const state = initializeGame(2035);
    state.actors = state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
      ? { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, effectiveCapacityMW: 20, currentWorkloadMW: 19.5, priceCentsPerMWQuarter: 40_500_000 } }
      : actor);
    const result = advanceQuarter(state);
    expect(result.ok, JSON.stringify(result)).toBe(true);
    if (!result.ok) return;
    const kestrel = result.state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
    expect(kestrel.hiddenMetrics.priceCentsPerMWQuarter).toBeGreaterThan(40_500_000);
  });

  it('keeps customer allocation deterministic and does not expose rival allocation metrics in public action text', () => {
    const first = advanceQuarter(initializeGame(77));
    const second = advanceQuarter(initializeGame(77));
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    const firstCustomer = first.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    const secondCustomer = second.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    expect(firstCustomer.hiddenMetrics).toEqual(secondCustomer.hiddenMetrics);
    const action = first.report.actorActions?.find((item) => item.kind === 'customer-allocation');
    expect(action?.summary).not.toMatch(/[0-9]/);
  });
  it('produces the same autonomous world outcome from the same seed and quarter', () => {
    const first = advanceQuarter(initializeGame(12345));
    const second = advanceQuarter(initializeGame(12345));
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.state.actors).toEqual(second.state.actors);
    expect(first.state.regionalMarkets).toEqual(second.state.regionalMarkets);
    expect(first.report.actorActions).toEqual(second.report.actorActions);
  });
});


  it('keeps the autonomous world coherent through twelve consecutive quarters', () => {
    let state = initializeGame(2035);
    const startingDemand = state.actors.find((actor) => actor.organizationId === 'asterion-ai')!.hiddenMetrics.demandMW;
    const observedActions = new Set<string>();
    let relationshipAfterLastFixedContract: number | undefined;

    for (let index = 0; index < 12; index += 1) {
      const result = advanceQuarter(state);
      expect(result.ok, `quarter ${state.quarter} should resolve`).toBe(true);
      if (!result.ok) return;
      expect(result.report.quarter).toBe(state.quarter);
      for (const action of result.report.actorActions ?? []) observedActions.add(action.kind);
      state = result.state;
      if (state.quarter === 6) relationshipAfterLastFixedContract = state.actors.find((actor) => actor.organizationId === 'asterion-ai')!.hiddenMetrics.relationshipScore;
      expect(validateGameState(state)).toEqual([]);
      expect(state.quarter).toBe(index + 2);
      for (const organization of state.organizations) {
        expect(Number.isSafeInteger(organization.cashCents)).toBe(true);
        expect(Number.isSafeInteger(organization.debtCents)).toBe(true);
      }
      for (const actor of state.actors) {
        for (const metric of Object.values(actor.hiddenMetrics)) {
          expect(Number.isFinite(metric)).toBe(true);
        }
      }
    }

    const finalDemand = state.actors.find((actor) => actor.organizationId === 'asterion-ai')!.hiddenMetrics.demandMW;
    expect(finalDemand).toBeGreaterThan(startingDemand);
    expect(observedActions.has('demand-growth')).toBe(true);
    expect(observedActions.has('customer-allocation')).toBe(true);
    expect(state.playerIntelligence.some((item) => item.metric.startsWith('contractRenewalRisk:'))).toBe(false);
    expect(state.operatingCompanies[0]!.contracts.some((contract) => contract.id === 'asterion-contract-a')).toBe(false);
    expect(state.operatingCompanies[0]!.contracts.some((contract) => contract.id === 'asterion-contract-b')).toBe(false);
    expect(state.actors.find((actor) => actor.organizationId === 'asterion-ai')!.hiddenMetrics.relationshipScore)
      .toBe(relationshipAfterLastFixedContract);
  });

describe('customer relationship and renewal intelligence', () => {
  it('tracks service history and shifts Asterion private renewal terms', () => {
    const state = initializeGame();
    const asterionBefore = state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    const initialMax = asterionBefore.hiddenMetrics['renewalMaxPrice:asterion-contract-a']!;
    const breachedState = {
      ...state,
      operatingCompanies: state.operatingCompanies.map((company) => ({
        ...company,
        capacity: { ...company.capacity, reliability: 0.97 },
      })),
    };
    const result = advanceQuarter(breachedState);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const asterionAfter = result.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    const nodeworksAfter = result.state.organizations.find((item) => item.id === 'nodeworks')!;
    expect(asterionAfter.hiddenMetrics.relationshipScore).toBeLessThan(65);
    expect(asterionAfter.hiddenMetrics.slaBreachStreak).toBe(1);
    expect(asterionAfter.hiddenMetrics['renewalMaxPrice:asterion-contract-a']).toBeLessThan(initialMax);
    expect(nodeworksAfter.reputation).toBeLessThan(74);
  });

  it('improves customer relationship after reliable service and publishes only an estimated renewal risk', () => {
    const result = advanceQuarter(initializeGame(2035));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const asterion = result.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    expect(asterion.hiddenMetrics.relationshipScore).toBeGreaterThan(65);
    const risk = result.state.playerIntelligence.find((item) =>
      item.metric === 'contractRenewalRisk:asterion-contract-a');
    expect(risk).toBeDefined();
    expect(risk!.knowledge).toBe('estimated');
    expect(risk!.min).toBeGreaterThanOrEqual(0);
    expect(risk!.max).toBeLessThanOrEqual(100);
    expect(risk!.confidence).toBeLessThan(1);
    expect(risk!.metric).not.toContain('renewalMaxPrice');
    expect(result.state.playerIntelligence.some((item) => item.metric === 'renewalMaxPrice:asterion-contract-a')).toBe(false);
  });

  it('prices renewal risk using Kestrel capacity freed by flexible-demand reallocation', () => {
    const makeState = (flexibleMW: number) => {
      const state = initializeGame(2035);
      state.actors = state.actors.map((actor) => {
        if (actor.organizationId === 'asterion-ai') {
          return { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, kestrelFlexibleMW: flexibleMW } };
        }
        if (actor.organizationId === 'kestrel-compute') {
          return { ...actor, hiddenMetrics: {
            ...actor.hiddenMetrics, effectiveCapacityMW: 24, currentWorkloadMW: 24,
          } };
        }
        return actor;
      });
      return state;
    };

    const withoutRebalancing = advanceAutonomousActors(makeState(0)).state;
    const withRebalancing = advanceAutonomousActors(makeState(8)).state;
    const riskWithout = withoutRebalancing.playerIntelligence.find((item) =>
      item.metric === 'contractRenewalRisk:asterion-contract-a')!;
    const riskWith = withRebalancing.playerIntelligence.find((item) =>
      item.metric === 'contractRenewalRisk:asterion-contract-a')!;

    expect(riskWith.min).toBeGreaterThan(riskWithout.min + 10);
    expect(riskWith.max).toBeGreaterThan(riskWithout.max + 10);
  });

  it('keeps relationship outcomes and intelligence deterministic for the same seed', () => {
    const first = advanceQuarter(initializeGame(991));
    const second = advanceQuarter(initializeGame(991));
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.state.actors.find((actor) => actor.organizationId === 'asterion-ai')?.hiddenMetrics)
      .toEqual(second.state.actors.find((actor) => actor.organizationId === 'asterion-ai')?.hiddenMetrics);
    expect(first.state.playerIntelligence).toEqual(second.state.playerIntelligence);
  });
});

describe('independent lender underwriting', () => {
  it('prices and sizes offers from borrower-specific credit quality and lender policy', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 500_000_000,
      termQuarters: 8, collateralDescription: 'Data-center equipment',
    }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const decisions = result.report.creditDecisions!;
    expect(decisions).toHaveLength(2);
    expect(decisions.every((item) => item.creditScore >= 300 && item.creditScore <= 850)).toBe(true);
    expect(decisions.every((item) => item.status === 'offered')).toBe(true);
    expect(decisions[0]!.quarterlyInterestRate).toBeGreaterThan(0);
    expect(result.state.loanOffers.filter((offer) => offer.borrowerId === 'nodeworks')).toHaveLength(3); // one opening offer plus two fresh lender decisions
    expect(validateGameState(result.state)).toEqual([]);
  });

  it('keeps a cash-rich holding and an operating subsidiary on separate credit assessments', () => {
    const state = initializeGame();
    const result = advanceQuarter(state, { requestCredit: [
      { borrowerId: 'nodeworks', requestedPrincipalCents: 200_000_000, termQuarters: 6 },
      { borrowerId: 'meridian-group', requestedPrincipalCents: 200_000_000, termQuarters: 6 },
    ] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const decisions = result.report.creditDecisions!;
    const nodeworks = decisions.filter((item) => item.borrowerId === 'nodeworks');
    const meridian = decisions.filter((item) => item.borrowerId === 'meridian-group');
    expect(nodeworks[0]!.creditScore).not.toBe(meridian[0]!.creditScore);
    expect(meridian.some((item) => item.status === 'rejected')).toBe(true);
  });

  it('rejects malformed or duplicate requests atomically', () => {
    const state = initializeGame();
    const before = JSON.stringify(state);
    const result = advanceQuarter(state, { requestCredit: [
      { borrowerId: 'nodeworks', requestedPrincipalCents: 100, termQuarters: 4 },
      { borrowerId: 'nodeworks', requestedPrincipalCents: 200, termQuarters: 4 },
    ] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.credit_request_duplicate')).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('allows a newly underwritten offer to be accepted in the following quarter', () => {
    const requested = advanceQuarter(initializeGame(), { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 200_000_000, termQuarters: 6,
    }] });
    expect(requested.ok).toBe(true);
    if (!requested.ok) return;
    const offerId = requested.report.creditDecisions?.find((item) =>
      item.lenderId === 'northstar-commercial-bank' && item.status === 'offered')?.offerId;
    expect(offerId).toBeDefined();
    const funded = advanceQuarter(requested.state, { acceptLoanOffers: [{ offerId: offerId! }] });
    expect(funded.ok).toBe(true);
    if (!funded.ok) return;
    expect(funded.state.debts.some((debt) => debt.id === `loan-${offerId}` && debt.borrowerId === 'nodeworks')).toBe(true);
    expect(funded.state.organizations.find((item) => item.id === 'nodeworks')!.debtCents)
      .toBe(requested.state.organizations.find((item) => item.id === 'nodeworks')!.debtCents + 200_000_000);
    expect(funded.report.loanAcceptances?.some((item) => item.offerId === offerId)).toBe(true);
    expect(validateGameState(funded.state)).toEqual([]);
  });

});


describe('debt covenant monitoring and enforcement', () => {
  const createFundedLoan = () => {
    const requested = advanceQuarter(initializeGame(), { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 200_000_000, termQuarters: 6,
    }] });
    if (!requested.ok) throw new Error('credit request failed');
    const offer = requested.state.loanOffers.find((item) => item.lenderId === 'northstar-commercial-bank' &&
      item.borrowerId === 'nodeworks' && item.status === 'available' && item.covenantTerms !== undefined)!;
    const funded = advanceQuarter(requested.state, { acceptLoanOffers: [{ offerId: offer.id }] });
    if (!funded.ok) throw new Error('loan acceptance failed');
    return { state: funded.state, offer, loanId: `loan-${offer.id}` };
  };
  const distressed = (state: ReturnType<typeof initializeGame>) => ({
    ...state,
    organizations: state.organizations.map((organization) => organization.id === 'nodeworks'
      ? { ...organization, cashCents: moneyFromCents(2_000_000_000) } : organization),
    operatingCompanies: state.operatingCompanies.map((company) => ({
      ...company, cashCosts: { ...company.cashCosts, operationsAndStaffingCents: moneyFromCents(2_000_000_000) },
    })),
  });

  it('attaches lender covenants and monitors them after the loan becomes effective', () => {
    const { state, offer, loanId } = createFundedLoan();
    const loan = state.debts.find((item) => item.id === loanId)!;
    expect(offer.covenantTerms?.minimumDebtServiceCoverage).toBeGreaterThan(0);
    expect(loan.covenantStartQuarter).toBe(3);
    expect(loan.covenantStatus).toBe('compliant');
    const result = advanceQuarter(distressed(state));
    expect(result.ok, JSON.stringify(result)).toBe(true);
    if (!result.ok) return;
    const update = result.report.covenantUpdates?.find((item) => item.debtId === loanId);
    expect(update?.status).toBe('grace');
    expect(update?.reasons.length).toBeGreaterThan(0);
    expect(result.state.debts.find((item) => item.id === loanId)?.covenantBreachStreak).toBe(1);
  });

  it('restricts new borrowing and applies a one-time rate step-up after grace expires', () => {
    const { state, offer, loanId } = createFundedLoan();
    const first = advanceQuarter(distressed(state));
    expect(first.ok, JSON.stringify(first)).toBe(true);
    if (!first.ok) return;
    const second = advanceQuarter(distressed(first.state));
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const loan = second.state.debts.find((item) => item.id === loanId)!;
    expect(loan.covenantStatus).toBe('breached');
    expect(loan.covenantPenaltyApplied).toBe(true);
    expect(loan.quarterlyInterestRate).toBeGreaterThan(offer.quarterlyInterestRate);
    const blocked = advanceQuarter(second.state, { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 100_000_000, termQuarters: 4,
    }] });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.issues.some((item) => item.code === 'command.covenant_borrowing_restricted')).toBe(true);
  });

  it('restores compliance and borrowing eligibility after financial performance recovers', () => {
    const { state, loanId } = createFundedLoan();
    const first = advanceQuarter(distressed(state));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = advanceQuarter(distressed(first.state));
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const recoveredCosts = {
      operationsAndStaffingCents: moneyFromCents(0),
      maintenanceCents: moneyFromCents(0),
      networkAndConnectivityCents: moneyFromCents(0),
      overheadComplianceInsuranceCents: moneyFromCents(0),
    };
    const curedState = {
      ...second.state,
      organizations: second.state.organizations.map((organization) => organization.id === 'nodeworks'
        ? { ...organization, cashCents: moneyFromCents(2_000_000_000) } : organization),
      operatingCompanies: second.state.operatingCompanies.map((company) => ({
        ...company, cashCosts: recoveredCosts,
      })),
    };
    const cured = advanceQuarter(curedState);
    expect(cured.ok).toBe(true);
    if (!cured.ok) return;
    expect(cured.report.covenantUpdates?.find((item) => item.debtId === loanId)?.status).toBe('compliant');
    const borrowing = advanceQuarter(cured.state, { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 100_000_000, termQuarters: 4,
    }] });
    expect(borrowing.ok).toBe(true);
  });
});


describe('debt refinancing and lender-led restructuring', () => {
  it('refinances an existing instrument atomically and settles the previous creditor', () => {
    const opening = initializeGame();
    const prepared = {
      ...opening,
      debts: opening.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
        ? { ...debt, lenderId: 'northstar-commercial-bank' } : debt),
      lenders: opening.lenders.map((lender) => lender.organizationId === 'northstar-commercial-bank'
        ? { ...lender, availableCapacityCents: moneyFromCents(2_000_000_000) } : lender),
    };
    const requested = advanceQuarter(prepared, { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 1_500_000_000, termQuarters: 6,
    }] });
    expect(requested.ok).toBe(true);
    if (!requested.ok) return;
    const offer = requested.state.loanOffers.find((item) =>
      item.lenderId === 'northstar-commercial-bank' && item.borrowerId === 'nodeworks' &&
      item.id === 'northstar-commercial-bank-nodeworks-q1')!;
    expect(offer.principalCents).toBe(1_500_000_000);
    const result = advanceQuarter(requested.state, { refinanceDebts: [{
      debtId: 'nodeworks-infrastructure-debt', offerId: offer.id, feeBasisPoints: 100,
    }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const oldDebt = result.state.debts.find((item) => item.id === 'nodeworks-infrastructure-debt')!;
    const newDebt = result.state.debts.find((item) => item.id === `loan-${offer.id}`)!;
    expect(oldDebt.principalCents).toBe(0);
    expect(newDebt.principalCents).toBe(1_500_000_000);
    expect(newDebt.lenderId).toBe('northstar-commercial-bank');
    expect(result.state.organizations.find((item) => item.id === 'nodeworks')!.debtCents).toBe(1_500_000_000);
    const northstarBridge = result.report.entityCashBridges.find((item) => item.organizationId === 'northstar-commercial-bank')!;
    expect(northstarBridge.interestIncomeCents).toBeGreaterThan(0);
    expect(result.state.organizations.find((item) => item.id === 'northstar-commercial-bank')!.cashCents)
      .toBe(northstarBridge.closingCashCents);
    expect(result.report.debtRefinancings?.[0]).toMatchObject({
      oldDebtId: 'nodeworks-infrastructure-debt', newDebtId: `loan-${offer.id}`,
      refinancedPrincipalCents: 1_400_000_000, feeCents: 14_000_000, netCashReleasedCents: 86_000_000,
    });
    expect(result.report.entityCashBridges.find((item) => item.organizationId === 'nodeworks')!.financingCashFlowCents)
      .toBe(86_000_000);
    expect(validateGameState(result.state)).toEqual([]);
  });

  it('settles overdue principal arrears when the old instrument is fully refinanced', () => {
    const opening = initializeGame();
    const prepared = {
      ...opening,
      organizations: opening.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: moneyFromCents(0) } : item),
      operatingCompanies: opening.operatingCompanies.map((company) => ({
        ...company, deliveredWorkloadMW: 0,
        cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
          networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
      })),
      debts: opening.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
        ? { ...debt, lenderId: 'northstar-commercial-bank', quarterlyInterestRate: 0,
            arrearsPrincipalCents: moneyFromCents(50_000_000), overdueQuarters: 1, paymentStatus: 'overdue' as const }
        : debt),
      lenders: opening.lenders.map((lender) => lender.organizationId === 'northstar-commercial-bank'
        ? { ...lender, availableCapacityCents: moneyFromCents(2_000_000_000) } : lender),
      loanOffers: opening.loanOffers.map((offer) => offer.id === 'northstar-nodeworks-q1'
        ? { ...offer, principalCents: moneyFromCents(1_500_000_000) } : offer),
    };
    const result = advanceQuarter(prepared, { refinanceDebts: [{
      debtId: 'nodeworks-infrastructure-debt', offerId: 'northstar-nodeworks-q1',
    }] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const settled = result.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')!;
    expect(settled.principalCents).toBe(0);
    expect(settled.arrearsPrincipalCents).toBe(0);
    expect(settled.paymentStatus).toBe('settled');
    expect(settled.overdueQuarters).toBe(0);
    expect(validateGameState(result.state)).toEqual([]);
  });

  it('refuses to refinance an instrument while accrued interest arrears remain unpaid', () => {
    const opening = initializeGame();
    const prepared = {
      ...opening,
      organizations: opening.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: 0 as typeof item.cashCents, debtCents: 100_000_000 as typeof item.debtCents } : item),
      operatingCompanies: opening.operatingCompanies.map((company) => ({
        ...company, deliveredWorkloadMW: 0,
        cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
          networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
      })),
      debts: opening.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
        ? { ...debt, lenderId: 'northstar-commercial-bank', principalCents: 100_000_000 as typeof debt.principalCents,
            arrearsInterestCents: 50_000_000 as typeof debt.principalCents }
        : debt),
    };
    const result = advanceQuarter(prepared, { refinanceDebts: [{
      debtId: 'nodeworks-infrastructure-debt', offerId: 'northstar-nodeworks-q1',
    }] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.debt_refinance_interest_arrears_unsettled')).toBe(true);
    expect(prepared.debts.find((item) => item.id === 'nodeworks-infrastructure-debt')?.arrearsInterestCents).toBe(50_000_000);
  });

  it('rejects refinancing when the replacement offer cannot cover principal and fees', () => {
    const opening = initializeGame();
    const prepared = {
      ...opening,
      debts: opening.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
        ? { ...debt, lenderId: 'northstar-commercial-bank' } : debt),
    };
    const requested = advanceQuarter(prepared, { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 100_000_000, termQuarters: 6,
    }] });
    expect(requested.ok).toBe(true);
    if (!requested.ok) return;
    const offer = requested.state.loanOffers.find((item) =>
      item.lenderId === 'northstar-commercial-bank' && item.id === 'northstar-commercial-bank-nodeworks-q1')!;
    const before = JSON.stringify(requested.state);
    const result = advanceQuarter(requested.state, { refinanceDebts: [{
      debtId: 'nodeworks-infrastructure-debt', offerId: offer.id,
    }] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.debt_refinance_amount_insufficient')).toBe(true);
    expect(JSON.stringify(requested.state)).toBe(before);
  });

  it('allows a distressed borrower to negotiate a maturity extension, rate reduction and covenant waiver', () => {
    const requested = advanceQuarter(initializeGame(), { requestCredit: [{
      borrowerId: 'nodeworks', requestedPrincipalCents: 200_000_000, termQuarters: 6,
    }] });
    expect(requested.ok).toBe(true);
    if (!requested.ok) return;
    const offer = requested.state.loanOffers.find((item) =>
      item.lenderId === 'northstar-commercial-bank' && item.borrowerId === 'nodeworks' &&
      item.covenantTerms !== undefined && item.status === 'available')!;
    const funded = advanceQuarter(requested.state, { acceptLoanOffers: [{ offerId: offer.id }] });
    expect(funded.ok).toBe(true);
    if (!funded.ok) return;
    const mildlyDistressed = (state: ReturnType<typeof initializeGame>) => ({
      ...state,
      operatingCompanies: state.operatingCompanies.map((company) => ({
        ...company, cashCosts: { ...company.cashCosts, operationsAndStaffingCents: moneyFromCents(375_000_000) },
      })),
    });
    const first = advanceQuarter(mildlyDistressed(funded.state));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = advanceQuarter(mildlyDistressed(first.state));
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const distressedDebt = second.state.debts.find((item) => item.id === `loan-${offer.id}`)!;
    expect(distressedDebt.covenantStatus).toBe('breached');
    const arrearsState = {
      ...second.state,
      organizations: second.state.organizations.map((organization) => organization.id === 'nodeworks'
        ? { ...organization, cashCents: moneyFromCents(0) } : organization),
      debts: second.state.debts.map((debt) => debt.id === distressedDebt.id
        ? { ...debt, arrearsInterestCents: moneyFromCents(50_000_000) } : debt),
    };
    const stressedBridge = buildQuarterReport(mildlyDistressed(arrearsState)).entityCashBridges
      .find((bridge) => bridge.organizationId === 'nodeworks')!;
    const minimumCashToAvoidNegativeBalance = Math.max(0, -stressedBridge.operatingCashContributionCents) + 1;
    const fundedArrearsState = {
      ...arrearsState,
      organizations: arrearsState.organizations.map((organization) => organization.id === 'nodeworks'
        ? { ...organization, cashCents: moneyFromCents(minimumCashToAvoidNegativeBalance) } : organization),
    };
    const restructured = advanceQuarter(mildlyDistressed(fundedArrearsState), { restructureDebts: [{
      debtId: distressedDebt.id,
      requestedMaturityQuarter: offer.maturityQuarter + 2,
      requestedQuarterlyInterestRate: offer.quarterlyInterestRate,
      requestCovenantWaiver: true,
      reason: 'Temporary energy-cost shock; preserve operating continuity.',
    }] });
    expect(restructured.ok, JSON.stringify(restructured)).toBe(true);
    if (!restructured.ok) return;
    const updated = restructured.state.debts.find((item) => item.id === distressedDebt.id)!;
    expect(restructured.report.debtRestructurings?.[0]?.status).toBe('accepted');
    expect(restructured.report.debtRestructurings?.[0]?.covenantWaived).toBe(true);
    expect(updated.maturityQuarter).toBe(offer.maturityQuarter + 2);
    expect(updated.quarterlyInterestRate).toBe(offer.quarterlyInterestRate);
    expect(updated.covenantTerms).toBeUndefined();
    expect(updated.covenantStatus).toBe('compliant');
    expect(updated.arrearsInterestCents).toBeGreaterThan(50_000_000);
    expect(validateGameState(restructured.state)).toEqual([]);
  });
});


describe('opening lender relationships', () => {
  it('assigns every opening debt facility to a named lender and gives opening offers covenant terms', () => {
    const state = initializeGame();
    expect(state.debts.find((debt) => debt.id === 'meridian-revolver')?.lenderId).toBe('northstar-commercial-bank');
    expect(state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')?.lenderId).toBe('frontier-development-bank');
    expect(state.loanOffers.every((offer) => offer.covenantTerms !== undefined)).toBe(true);
    expect(validateGameState(state)).toEqual([]);
  });
});


describe('debt arrears reporting', () => {
  it('includes both unpaid interest and principal in total arrears', () => {
    const opening = initializeGame();
    const prepared = {
      ...opening,
      organizations: opening.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: moneyFromCents(0), debtCents: moneyFromCents(100_000_000) } : item),
      operatingCompanies: opening.operatingCompanies.map((company) => ({
        ...company, deliveredWorkloadMW: 0,
        cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
          networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
      })),
      debts: opening.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
        ? { ...debt, principalCents: moneyFromCents(100_000_000), quarterlyInterestRate: 0,
            arrearsPrincipalCents: moneyFromCents(50_000_000), arrearsInterestCents: moneyFromCents(25_000_000) }
        : debt),
    };
    const result = advanceQuarter(prepared);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.debtArrears?.[0]).toMatchObject({
      debtId: 'nodeworks-infrastructure-debt',
      unpaidInterestCents: 25_000_000,
      unpaidDueCents: 50_000_000,
      totalArrearsCents: 75_000_000,
    });
  });
});

describe('contractual cross-default', () => {
  it('activates only on opted-in instruments of the same legal borrower and releases after cure', () => {
    const opening = initializeGame();
    const prepared = {
      ...opening,
      organizations: opening.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: moneyFromCents(0), debtCents: moneyFromCents(item.debtCents + 200_000_000) }
        : item),
      operatingCompanies: opening.operatingCompanies.map((company) => ({
        ...company, deliveredWorkloadMW: 0,
        cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
          networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
      })),
      debts: [
        ...opening.debts,
        { id: 'nodeworks-cross-defaulted-loan', borrowerId: 'nodeworks', lenderId: 'northstar-commercial-bank',
          principalCents: moneyFromCents(100_000_000), quarterlyInterestRate: 0, crossDefaultClause: true },
        { id: 'nodeworks-no-cross-default-loan', borrowerId: 'nodeworks', lenderId: 'northstar-commercial-bank',
          principalCents: moneyFromCents(100_000_000), quarterlyInterestRate: 0, crossDefaultClause: false },
      ],
    };
    const first = advanceQuarter(prepared);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = advanceQuarter(first.state);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const optedIn = second.state.debts.find((debt) => debt.id === 'nodeworks-cross-defaulted-loan')!;
    const optedOut = second.state.debts.find((debt) => debt.id === 'nodeworks-no-cross-default-loan')!;
    expect(second.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')?.paymentStatus).toBe('defaulted');
    expect(optedIn.paymentStatus).toBe('current');
    expect(optedIn.crossDefaultedByDebtId).toBe('nodeworks-infrastructure-debt');
    expect(optedOut.crossDefaultedByDebtId).toBeUndefined();
    expect(second.report.crossDefaults?.some((line) =>
      line.affectedDebtId === optedIn.id && line.triggerDebtId === 'nodeworks-infrastructure-debt' && line.action === 'activated')).toBe(true);

    const cureInput = {
      ...second.state,
      organizations: second.state.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: moneyFromCents(2_000_000_000) } : item),
    };
    const cured = advanceQuarter(cureInput);
    expect(cured.ok).toBe(true);
    if (!cured.ok) return;
    expect(cured.state.debts.find((debt) => debt.id === optedIn.id)?.crossDefaultedByDebtId).toBeUndefined();
    expect(cured.report.crossDefaults?.some((line) =>
      line.affectedDebtId === optedIn.id && line.action === 'released')).toBe(true);
    expect(validateGameState(cured.state)).toEqual([]);
  });

  it('records the release and activation when the cross-default source switches', () => {
    const opening = initializeGame();
    const prepared = {
      ...opening,
      organizations: opening.organizations.map((item) => item.id === 'nodeworks'
        ? { ...item, cashCents: moneyFromCents(1_000_000), debtCents: moneyFromCents(300_000_000) } : item),
      operatingCompanies: opening.operatingCompanies.map((company) => ({
        ...company, deliveredWorkloadMW: 0,
        cashCosts: { operationsAndStaffingCents: moneyFromCents(0), maintenanceCents: moneyFromCents(0),
          networkAndConnectivityCents: moneyFromCents(0), overheadComplianceInsuranceCents: moneyFromCents(0) },
      })),
      debts: [
        ...opening.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
          ? { ...debt, principalCents: moneyFromCents(100_000_000), quarterlyInterestRate: 0,
              arrearsPrincipalCents: moneyFromCents(1_000_000), overdueQuarters: 2, paymentStatus: 'defaulted' as const }
          : debt),
        { id: 'nodeworks-second-default', borrowerId: 'nodeworks', lenderId: 'northstar-commercial-bank',
          principalCents: moneyFromCents(100_000_000), quarterlyInterestRate: 0,
          arrearsPrincipalCents: moneyFromCents(1_000_000), overdueQuarters: 2, paymentStatus: 'defaulted' as const },
        { id: 'nodeworks-cross-defaulted-loan', borrowerId: 'nodeworks', lenderId: 'northstar-commercial-bank',
          principalCents: moneyFromCents(100_000_000), quarterlyInterestRate: 0, crossDefaultClause: true,
          crossDefaultedByDebtId: 'nodeworks-infrastructure-debt', paymentStatus: 'current' as const },
      ],
    };
    const result = advanceQuarter(prepared);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const affected = result.state.debts.find((debt) => debt.id === 'nodeworks-cross-defaulted-loan')!;
    expect(result.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')?.paymentStatus).toBe('current');
    expect(result.state.debts.find((debt) => debt.id === 'nodeworks-second-default')?.paymentStatus).toBe('defaulted');
    expect(affected.crossDefaultedByDebtId).toBe('nodeworks-second-default');
    expect(result.report.crossDefaults).toContainEqual({
      affectedDebtId: affected.id, triggerDebtId: 'nodeworks-infrastructure-debt',
      borrowerId: 'nodeworks', lenderId: 'northstar-commercial-bank', action: 'released',
    });
    expect(result.report.crossDefaults).toContainEqual({
      affectedDebtId: affected.id, triggerDebtId: 'nodeworks-second-default',
      borrowerId: 'nodeworks', lenderId: 'northstar-commercial-bank', action: 'activated',
    });
    expect(validateGameState(result.state)).toEqual([]);
  });
});


describe('complete game-state invariants', () => {
  it('rejects malformed markets, actor metrics, intelligence ranges and operating costs', () => {
    const state = initializeGame();
    state.regionalMarkets[0] = { ...state.regionalMarkets[0]!, quarterHours: Number.NaN };
    state.actors[0] = { ...state.actors[0]!, hiddenMetrics: { ...state.actors[0]!.hiddenMetrics, invalidMetric: Number.NaN } };
    state.playerIntelligence[0] = { ...state.playerIntelligence[0]!, min: 30, max: 20 };
    state.operatingCompanies[0] = { ...state.operatingCompanies[0]!,
      cashCosts: { ...state.operatingCompanies[0]!.cashCosts, maintenanceCents: moneyFromCents(-1) } };
    const issues = validateGameState(state);
    expect(issues.some((item) => item.code === 'market.state_invalid')).toBe(true);
    expect(issues.some((item) => item.code === 'actor.metric_invalid')).toBe(true);
    expect(issues.some((item) => item.code === 'intelligence.estimate_invalid')).toBe(true);
    expect(issues.some((item) => item.code === 'company.cash_cost_invalid')).toBe(true);
  });

  it('rejects duplicate identities, orphan ownership entries and negative contract prices', () => {
    const state = initializeGame();
    state.organizations.push({ ...state.organizations[0]!, id: 'nodeworks' });
    state.actors.push({ ...state.actors[0]! });
    state.ownership.push({ ownerId: 'missing-owner', companyId: 'missing-company', shares: 1, votingShares: 1 });
    state.operatingCompanies[0] = { ...state.operatingCompanies[0]!, contracts: state.operatingCompanies[0]!.contracts.map((contract, index) => index === 0
        ? { ...contract, priceCentsPerMWQuarter: moneyFromCents(-1) } : contract) };
    const issues = validateGameState(state);
    expect(issues.some((item) => item.code === 'organization.id_duplicate')).toBe(true);
    expect(issues.some((item) => item.code === 'actor.id_duplicate')).toBe(true);
    expect(issues.some((item) => item.code === 'ownership.stake_invalid')).toBe(true);
    expect(issues.some((item) => item.code === 'contract.value_invalid')).toBe(true);
  });

  it('rejects invalid holding-company policy and duplicate regional-market IDs', () => {
    const state = initializeGame();
    state.holding = { ...state.holding, leadershipCapacityPerQuarter: 0, institutionalAccess: 101 };
    state.regionalMarkets.push({ ...state.regionalMarkets[0]! });
    const issues = validateGameState(state);
    expect(issues.some((item) => item.code === 'holding.state_invalid')).toBe(true);
    expect(issues.some((item) => item.code === 'market.id_duplicate')).toBe(true);
  });
});

describe('quarter funding and debt-service invariants', () => {
  it('aggregates revolving drawdowns and accepted offers against one lender cash and capacity budget', () => {
    const opening = initializeGame();
    const state = {
      ...opening,
      lenders: opening.lenders.map((lender) => lender.organizationId === 'northstar-commercial-bank'
        ? { ...lender, availableCapacityCents: moneyFromCents(300_000_000) } : lender),
    };
    const result = advanceQuarter(state, {
      debtDrawdowns: [{ debtId: 'meridian-revolver', principalCents: 200_000_000 }],
      acceptLoanOffers: [{ offerId: 'northstar-nodeworks-q1' }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.lender_capacity_insufficient')).toBe(true);
  });

  it('rejects drawing a facility that is also being refinanced in the same quarter', () => {
    const opening = initializeGame();
    const state = {
      ...opening,
      loanOffers: opening.loanOffers.map((offer) => offer.id === 'frontier-meridian-q1'
        ? { ...offer, principalCents: moneyFromCents(310_000_000) } : offer),
    };
    const result = advanceQuarter(state, {
      debtDrawdowns: [{ debtId: 'meridian-revolver', principalCents: 10_000_000 }],
      refinanceDebts: [{ debtId: 'meridian-revolver', offerId: 'frontier-meridian-q1' }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.debt_drawdown_refinance_conflict')).toBe(true);
  });

  it('rejects a same-quarter acceleration notice and restructuring proposal for one debt', () => {
    const state = initializeGame();
    state.debts = state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
      ? { ...debt, paymentStatus: 'defaulted' as const, overdueQuarters: 2 } : debt);
    const result = advanceQuarter(state, {
      accelerateDebts: [{ debtId: 'nodeworks-infrastructure-debt' }],
      restructureDebts: [{ debtId: 'nodeworks-infrastructure-debt', requestedMaturityQuarter: 10 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((item) => item.code === 'command.debt_acceleration_restructure_conflict')).toBe(true);
  });

  it('includes arrears and maturity principal in credit DSCR while excluding settled debt', () => {
    const state = initializeGame();
    state.debts = [{
      id: 'test-maturing-debt', borrowerId: 'nodeworks', principalCents: moneyFromCents(100_000_000),
      quarterlyInterestRate: 0.01, maturityQuarter: state.quarter,
      arrearsPrincipalCents: moneyFromCents(10_000_000), arrearsInterestCents: moneyFromCents(5_000_000),
      scheduledPrincipalCentsPerQuarter: moneyFromCents(10_000_000),
    }, {
      id: 'test-settled-debt', borrowerId: 'nodeworks', principalCents: moneyFromCents(0),
      quarterlyInterestRate: 0.05, scheduledPrincipalCentsPerQuarter: moneyFromCents(50_000_000),
      paymentStatus: 'settled',
    }];
    const assessment = calculateCreditAssessment(state, 'nodeworks', moneyFromCents(53_000_000));
    expect(assessment?.debtServiceCoverage).toBeCloseTo(0.5, 6);
  });

  it('reduces credit capacity when trade creditors remain unpaid or overdue', () => {
    const opening = initializeGame(2035);
    const baseline = calculateCreditAssessment(opening, 'nodeworks', moneyFromCents(53_000_000))!;
    const distressed = {
      ...opening,
      quarter: 2,
      operatingPayables: [{
        id: 'nodeworks-energy-q1',
        entityId: 'nodeworks',
        creditorClass: 'energy' as const,
        originalAmountCents: moneyFromCents(200_000_000),
        outstandingAmountCents: moneyFromCents(200_000_000),
        incurredQuarter: 1,
        dueQuarter: 1,
        priority: 2,
      }],
    };
    const assessment = calculateCreditAssessment(distressed, 'nodeworks', moneyFromCents(53_000_000))!;
    expect(assessment.operatingPayablesCents).toBe(200_000_000);
    expect(assessment.overdueOperatingPayablesCents).toBe(200_000_000);
    expect(assessment.cashFlowAfterOperatingPayablesCents).toBe(-147_000_000);
    expect(assessment.debtServiceCoverage).toBeLessThan(baseline.debtServiceCoverage);
    expect(assessment.score).toBeLessThan(baseline.score);
  });

  it('rejects negative cash balances and non-finite reputation values in persisted state', () => {
    const state = initializeGame();
    state.organizations = state.organizations.map((organization) => organization.id === 'nodeworks'
      ? { ...organization, cashCents: moneyFromCents(-1), reputation: Number.NaN } : organization);
    const issues = validateGameState(state);
    expect(issues.some((item) => item.code === 'finance.cash_negative')).toBe(true);
    expect(issues.some((item) => item.code === 'organization.reputation_out_of_range')).toBe(true);
  });

  it('keeps Kestrel effective capacity and workload synchronized after expansion and flexible allocation', () => {
    const state = initializeGame();
    state.actors = state.actors.map((actor) => actor.organizationId === 'kestrel-compute'
      ? { ...actor, hiddenMetrics: { ...actor.hiddenMetrics, expansionPipelineQuarters: 1, expansionOrderPlacedQuarter: 1 } }
      : actor);
    state.equipmentOrders = [{
      id: 'kestrel-expansion-delivery', buyerId: 'kestrel-compute', quantityMWEquivalent: 2,
      placedQuarter: 1, deliveryQuarter: 1, status: 'delivered',
    }];
    const result = advanceQuarter(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const kestrel = result.state.actors.find((actor) => actor.organizationId === 'kestrel-compute')!;
    const asterion = result.state.actors.find((actor) => actor.organizationId === 'asterion-ai')!;
    expect(kestrel.hiddenMetrics.effectiveCapacityMW).toBe(26);
    expect(kestrel.hiddenMetrics.effectiveCapacityMinMW).toBe(24);
    expect(kestrel.hiddenMetrics.currentWorkloadMW).toBeCloseTo(19 + (asterion.hiddenMetrics.kestrelFlexibleMW ?? 0), 8);
    expect(kestrel.hiddenMetrics.currentWorkloadMW).toBeLessThanOrEqual(kestrel.hiddenMetrics.effectiveCapacityMW!);
  });
});

describe('creditor acceleration', () => {
  it('issues a one-quarter notice and makes the full outstanding principal due next quarter', () => {
    const state = initializeGame();
    state.quarter = 2;
    state.debts = state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
      ? { ...debt, paymentStatus: 'defaulted' as const, overdueQuarters: 2 }
      : debt);
    const notice = advanceQuarter(state, { accelerateDebts: [{ debtId: 'nodeworks-infrastructure-debt' }] });
    expect(notice.ok).toBe(true);
    if (!notice.ok) return;
    const noticedDebt = notice.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')!;
    expect(noticedDebt.accelerationNoticeQuarter).toBe(2);
    expect(noticedDebt.acceleratedAtQuarter).toBe(3);
    expect(notice.report.debtAccelerations).toContainEqual({
      debtId: 'nodeworks-infrastructure-debt', borrowerId: 'nodeworks',
      lenderId: 'frontier-development-bank', effectiveQuarter: 3, action: 'notice-issued',
    });
    expect(noticedDebt.principalCents).toBe(1_400_000_000);

    const effective = advanceQuarter(notice.state);
    expect(effective.ok).toBe(true);
    if (!effective.ok) return;
    expect(effective.report.debtAccelerations).toContainEqual({
      debtId: 'nodeworks-infrastructure-debt', borrowerId: 'nodeworks',
      lenderId: 'frontier-development-bank', effectiveQuarter: 3, action: 'acceleration-effective',
    });
    expect(effective.report.debtArrears?.some((line) =>
      line.debtId === 'nodeworks-infrastructure-debt' && line.unpaidDueCents > 0)).toBe(true);
    expect(effective.state.debts.find((debt) => debt.id === 'nodeworks-infrastructure-debt')?.principalCents)
      .toBe(1_400_000_000);
    expect(validateGameState(effective.state)).toEqual([]);
  });

  it('rejects acceleration without a default trigger and prevents ordinary restructuring after notice', () => {
    const state = initializeGame();
    const invalid = advanceQuarter(state, { accelerateDebts: [{ debtId: 'nodeworks-infrastructure-debt' }] });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.issues.some((item) => item.code === 'command.debt_acceleration_no_default')).toBe(true);

    const defaulted = {
      ...state,
      debts: state.debts.map((debt) => debt.id === 'nodeworks-infrastructure-debt'
        ? { ...debt, paymentStatus: 'defaulted' as const, overdueQuarters: 2 } : debt),
    };
    const notice = advanceQuarter(defaulted, { accelerateDebts: [{ debtId: 'nodeworks-infrastructure-debt' }] });
    expect(notice.ok).toBe(true);
    if (!notice.ok) return;
    const blocked = advanceQuarter(notice.state, { restructureDebts: [{
      debtId: 'nodeworks-infrastructure-debt', requestedMaturityQuarter: 10,
    }] });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.issues.some((item) => item.code === 'command.debt_restructure_accelerated')).toBe(true);
  });
});
