/**
 * The face of `secret/`: a factory's Secrets, their files behind one door, what names a key of one, and which uses await a value.
 */
export { awaitedUses, awaitsSaid, stepAwaits, type SecretsStanding } from './awaited.ts';
export {
  ENGINE_SECRET,
  engineSecretOf,
  REFERENCE_NAME,
  secretEnvOf,
  secretRefOf,
  secretRefWritten,
  secretsNamed,
  type EnvNamed,
  type SecretVariable,
} from './reference.ts';
export { stepUses, useLine, type StepNaming } from './step-uses.ts';
