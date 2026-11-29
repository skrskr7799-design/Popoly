import {useI18n} from '../../i18n';
import {localizedQuarterCount,localizedNumber} from '../../i18n/gameMessages';
import {quantity,unitLabel,remainingQuarterText} from '../../i18n/gameTemplates';
const locale=()=>useI18n.getState().locale;

/** Localize display values without modifying canonical amounts or units. */
export function formatMW(value:number,digits?:number){return quantity(value,'MW',locale(),digits);}
export function formatEquipment(value:number,digits?:number){return quantity(value,'MW-eq',locale(),digits);}
export function formatPP(value:number,digits=2){return quantity(value,'pp',locale(),digits);}
export function formatTerm(count:number){return localizedQuarterCount(count,locale());}
export function formatRemaining(count:number){return remainingQuarterText(count,locale());}
export function formatUnit(unit:Parameters<typeof unitLabel>[0]){return unitLabel(unit,locale());}
export function formatDecimal(value:number,digits:number){return localizedNumber(value,locale(),{minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:false});}

export function formatMoney(cents: number, compact = false): string {
  const millions = cents / 100_000_000;
  if (compact || Math.abs(millions) >= 1) {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency', currency: 'USD', notation: 'standard',
      minimumFractionDigits: 0, maximumFractionDigits: 0,
    }).format(millions * 1_000_000);
  }
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatMillions(cents: number): string {
  return `$${(cents / 100_000_000).toFixed(2)}m`;
}

export function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatQuarter(quarter: number): string {
  const year = 2035 + Math.floor((quarter - 1) / 4);
  return `Q${((quarter - 1) % 4) + 1} · ${year}`;
}

/** Preserve cent precision for per-unit prices; ledger amounts keep their existing format. */
export function formatUnitPrice(cents:number):string { return new Intl.NumberFormat('en-GB',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100); }
