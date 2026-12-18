/**
 * A packet — what a step handed the step that takes its declared output — as a chip: its label (the giver's name), and how many fields
 * and files it carried, in the same words on a picked node's handoff in the graph and in the taker's Got.
 */
import type { Packet } from '@/lib/canvas';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * A packet in words: `plan · 2 fields · 1 file`, or `plan` alone where its giver was not read, so its counts are not known.
 *
 * @param packet the packet, read for its label and its counts
 */
export const packetWords = (packet: Pick<Packet, 'label' | 'fields' | 'files'>) =>
  packet.fields === null || packet.files === null
    ? packet.label
    : `${packet.label} · ${plural(packet.fields, 'field')} · ${plural(packet.files, 'file')}`;
