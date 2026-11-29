import type {StoryKind} from '../../systems/pressReputation';
import type {ArtId} from '../../art/assets';
export const pressHeadlines:Record<StoryKind,string>={
 'cyber-incident':'Pale Circuit disruption affects NodeWorks',
 'service-leak':'Documents confirm NodeWorks service credits',
 'supplier-booking':'Kestrel reserves another equipment lot',
 'grid-payment-delay':'Grid bulletin reports Kestrel payment delay',
 'factory-expansion':'Silicon Vein expands production capacity'
};
export const pressArt:Record<StoryKind,ArtId>={
 'cyber-incident':'event-cyber-incident','service-leak':'event-press-leak','supplier-booking':'industrial-complex','grid-payment-delay':'event-rival-distress','factory-expansion':'industrial-complex'
};
