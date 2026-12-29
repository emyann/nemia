/**
 * The guard of the stories' comparison: in a run that compares (`approvedCompare`), every story that passes says it was compared
 * (`compared`, which `compare.ts` writes on its task's meta once its pictures match), and a run in which one did not fails, naming its
 * file. What is not compared passes as a story that matches does, so without this a comparison that stops being registered part-way
 * through a run leaves it green. It stands in Vitest's own process, apart from the page the comparison runs in, and says at the end of
 * the run how many story files were compared, so a log holds the count.
 */
import type { Plugin } from 'vitest/config';
import type { Reporter, TestProject } from 'vitest/node';

/**
 * Says how many of `project`'s story files were compared at the end of a run, and fails the run where a story passed uncompared.
 * @param project The Vitest project the stories run in.
 */
const comparedSaid = (project: TestProject) =>
  ({
    onTestRunEnd: (modules) => {
      const ran = modules.filter((module) => module.project.name === project.name);
      const missed = ran.filter((module) => [...module.children.allTests('passed')].some((story) => story.meta().compared !== true));
      console.log(`stories: ${ran.length - missed.length} of ${ran.length} story files compared against their approved pictures`);
      if (missed.length === 0) return;
      console.error(
        `stories: these passed with a story compared against no picture, so the run fails: find what kept .storybook/compare.ts from ` +
          `running for them (a clock left stopped by the file before, for one):\n${missed.map((module) => `  ${module.relativeModuleId}\n`).join('')}`,
      );
      process.exitCode = 1;
    },
  }) satisfies Reporter;

/** The Vite plugin that adds the guard to a project of stories, where its run compares them. */
export const everyCompared = () =>
  ({
    name: 'nemia:every-story-compared',
    configureVitest: ({ vitest, project }) => {
      if (project.getProvidedContext().approvedCompare) vitest.config.reporters.push(comparedSaid(project));
    },
  }) satisfies Plugin;
