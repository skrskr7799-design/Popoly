import type {CharacterId} from '../../systems/characters';
import type {ArtId} from '../../art/assets';
import type {DilemmaFamily} from '../../systems/dilemmas';

export const characterArt:Record<CharacterId,ArtId>={
 'mara-voss':'mara-voss','daniel-crow':'daniel-crow','anna-lane':'anna-lane','hiroshi-tanaka':'hiroshi-tanaka','inspector-ramos':'inspector-ramos','lena-orlova':'lena-orlova','northstar-director':'eleanor-ward','frontier-director':'adrian-keller','aurelia-director':'selene-ardent'
};
export const dilemmaArt:Record<DilemmaFamily,ArtId>={
 'substation-outage':'event-grid-outage','grid-inspection':'event-regulatory-review','sla-premium':'event-premium-sla','equipment-window':'event-equipment-shortage','quanta-offer':'event-quanta-forge','quanta-recovery':'research-lab','exclusive-offer':'event-exclusive-contract','exclusive-counter':'event-exclusive-contract','exclusive-final':'event-exclusive-contract','project-milestone':'nodeworks-datacenter','sla-bargain':'event-premium-sla'
};
