/** How an argument of a printed command line is quoted (`shellArg`), pure, for every line Nemia hands a person to type. */

/**
 * An argument of a command line, quoted for a shell where it holds anything but plain characters.
 * @param arg The argument as it is, unquoted.
 */
export const shellArg = (arg: string) => (/^[\w./:=@+-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`);
