import type { CheckRemediesOf } from '../../contracts/check-remedies.contract.ts';
import type { RemedyPressableOf } from '../../contracts/remedy-pressable.contract.ts';
export const remediesNone: CheckRemediesOf = (_c, _s) => [];
export const remediesRetry: CheckRemediesOf = (_c, _s) => ['retry'];
export const pressableNo: RemedyPressableOf = (_at) => false;
export const pressableYes: RemedyPressableOf = (_at) => true;
