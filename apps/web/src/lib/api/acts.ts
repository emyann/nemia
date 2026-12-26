/**
 * A command of a fix, sent as the api request `objects` derives from it: the same request, and so the same permission, as typing it.
 */
import { sendWorked, type ActSent } from './objects.ts';

/**
 * Sends one command of a fix; rejects with the api's refusal in its own words (`WriteRefusal`), or why nothing answered.
 * @param sent The request worked out of the command (`actRequest`).
 */
export const sendAct = (sent: ActSent) => sendWorked(sent, 'It may be done. Read the page again before pressing again.');
