import type {GameMessageId} from '../../i18n/gameMessages';

export const editorialSubjects={
 'actor.demand-growth':'asterion-demand',
 'actor.terms-tight':'commercial-terms',
 'actor.terms-competitive':'commercial-terms',
 'actor.expansion-completed':'kestrel-capacity',
 'actor.equipment-delivery-delayed':'logistics-delay',
 'actor.expansion-delayed':'kestrel-construction',
 'actor.expansion-started':'kestrel-construction',
 'actor.equipment-procurement-delayed':'logistics-delay',
 'actor.contract-expired':'contract-allocation',
 'actor.customer-allocation':'contract-allocation',
 'actor.energy-tight':'energy-pricing',
 'actor.energy-adjusted':'energy-pricing',
 'actor.regulatory-review':'infrastructure-authority',
 'press.cyber-incident':'cyber-disruption',
 'press.service-leak':'service-credits',
 'press.supplier-booking':'silicon-vein',
 'press.grid-payment-delay':'energy-pricing',
 'rival.booking-bulletin':'silicon-vein',
 'rival.payment-bulletin':'energy-pricing',
 'rival.equipment-sale':'silicon-vein',
 'rival.power-release':'energy-pricing',
 'press.factory-expansion':'factory-expansion',
} as const satisfies Record<GameMessageId,string>;

export const editorialVariants=['a','b','c','d'] as const;
/** Stable hash, independent of locale, ordering, rendering and game RNG. */
export function editorialHash(id:string):number{
 let hash=2166136261;
 for(let i=0;i<id.length;i++){hash=Math.imul(hash^id.charCodeAt(i),16777619);}
 return hash>>>0;
}
/** Only use illustrations belonging to the actual public record's subject.
 * Cyber stock art with an apparent attacker is reserved, not shown as evidence. */
export function editorialImageName(template:GameMessageId,id:string):string{
 const subject=editorialSubjects[template];
 const variants=subject==='cyber-disruption'?(['b','d'] as const):editorialVariants;
 return 'news-'+subject+'-'+variants[editorialHash(id)%variants.length]+'.webp';
}
