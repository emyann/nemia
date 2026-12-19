/** The zoom of a diagram far wider than its page: it is drawn whole, and a person zooms into it and moves it. Every page runs this. */
export {};

const wide = document.querySelectorAll<HTMLElement>('.drawing[data-zoom]');
if (wide.length > 0) {
  const { enableZoom } = await import('pele/core');
  for (const drawing of wide) enableZoom(drawing, { controls: true });
}
