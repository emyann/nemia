export { domLayout as default } from "motion/react";

/*
 * What Motion needs to glide and to leave, loaded on demand by `glide.tsx`.
 * It is a file of its own because a bundler splits at a module: `glide.tsx`
 * already imports `motion/react`, so asking for that same module there with
 * `import()` would split nothing off.
 */
