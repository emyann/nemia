export const makeDatabase = (run: string, region: string) => Promise.resolve(`${run}.${region}`);
export const dropDatabase = (_run: string) => Promise.resolve();
