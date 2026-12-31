/**
 * The variables a program of a template is given (`env:` of `programs/<name>/program.yaml`), and why one is refused: read as the template
 * is written (`programRefusals`, programs.ts), and again once its settings are rendered (`renderedProgram`, factory/applied/render.ts), so
 * a key no Secret has is refused before anything is filed. Pure.
 */
import { secretRefWritten, secretsNamed } from '../secret/index.ts';
import { PROGRAM_BESIDE, variableWhy } from '../variables/variable.ts';
import { isMap } from './layout.ts';

/** A program's variables as its document says them, and whether factories share it. */
type EnvDeclared = { readonly name: string; readonly env: unknown; readonly shared: unknown };

/**
 * Why each variable a program names is refused: it is one Nemia sets or reserves, no variable's name, or neither a text nor a key of a
 * Secret; or it is a key of a Secret, where factories share the program: a Secret is one factory's, and one process would hold it for all.
 * @param declared The program's name, its variables and whether it is shared.
 * @param draft Whether its setting expressions are not filled yet.
 */
export const programEnvRefused = (declared: EnvDeclared, draft: boolean) => {
  const { name, env, shared } = declared;
  const secrets = shared === true ? secretsNamed(env, secretRefWritten) : [];
  return [
    ...Object.entries(isMap(env) ? env : {}).flatMap(([variable, value]) => {
      const why = variableWhy(variable, value, PROGRAM_BESIDE, draft);
      return why === undefined
        ? []
        : [{ at: ['env', variable] satisfies string[], message: `the program ${name}: \`env: { ${variable}: … }\` ${why}` }];
    }),
    ...secrets.map((one) => ({
      at: ['env', one.as] satisfies string[],
      message: `the program ${name} is shared, one process for several factories, and ${one.as} names a key of a Secret, which is one factory's: remove \`shared: true\`, or the variable.`,
    })),
  ];
};
