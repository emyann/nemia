/**
 * The view catalog as the api serves it (objects' `ViewCatalog`): the parts a view may name (`catalogRead`) and the shapes an output
 * schema may name by `x-shape`, each with the schema it stands for (`SHAPES`) and the part it is drawn by (objects' `shapePartOf`). It
 * takes nothing and compiles no schema. Apart from `view/`, whose face the pure entries load and which so takes no value of objects. Pure.
 */
import { FIELD_SHAPES, shapePartOf, type FieldShape, type ViewCatalog } from 'objects';
import { SHAPES } from '../question/index.ts';
import { catalogRead } from '../view/index.ts';

/** What a field of each shape holds, in a line a schema's author reads. */
const SAID: Record<FieldShape, string> = {
  questions: 'Questions for a person, each with its options.',
  budgets: 'The budgets a step proposes for the steps after it.',
  parts: 'The parts a step cuts its work into, each to start as a run.',
  changes: 'Changes to cards and other objects, for a later step to carry out.',
  asks: 'What a step asks a person for around its gate: work to wait for, or a thing to do.',
  link: 'An address, or null where there is none.',
  commit: 'A commit, or null where there is none.',
};

/** Every part a view may name and every shape a field may name. */
export const viewCatalog = () =>
  ({
    parts: catalogRead(),
    shapes: FIELD_SHAPES.map((shape) => ({ shape, said: SAID[shape], part: shapePartOf(shape), schema: { ...SHAPES[shape] } })),
  }) satisfies ViewCatalog;
