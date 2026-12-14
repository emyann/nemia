/**
 * The field of a refusal that names a step of the run, by the step's name: its key in the run's `steps`.
 * @param name The step's name.
 */
export const stepField = (name: string) => `steps[${name}]`;
