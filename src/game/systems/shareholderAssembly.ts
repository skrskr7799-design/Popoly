import type {GameState} from '../domain/types';
// Scheduled ordinary resolutions every two quarters; board decisions and secondary transfers are not resolutions.
export const ASSEMBLY_MESSAGE='Shareholder resolutions require the next even-quarter assembly.';
export const assemblyRestricted=(s:GameState,q=s.quarter)=>s.assemblyVersion===1&&q%2!==0;
