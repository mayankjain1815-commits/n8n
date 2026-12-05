import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const workflowPath = path.resolve(here, '../../.github/workflows/mutation-health-nightly.yml');

// Slice one top-level (`  <name>:`) job out of the workflow so assertions can't
// accidentally match a step in a different job.
function jobBlock(source, job) {
	const start = source.search(new RegExp(`^  ${job}:$`, 'm'));
	if (start === -1) throw new Error(`Workflow job "${job}" not found`);
	const rest = source.slice(start + 1);
	const next = rest.search(/^  [a-zA-Z0-9_-]+:$/m);
	return next === -1 ? rest : rest.slice(0, next);
}

describe('mutation-health nightly workflow', () => {
	it('installs workspace dependencies in the mutate job before invoking Stryker', () => {
		const mutate = jobBlock(readFileSync(workflowPath, 'utf8'), 'mutate');

		const mutateStep = mutate.indexOf('scripts/mutation-health/mutate.mjs');
		assert.notEqual(mutateStep, -1, 'mutate job must invoke mutate.mjs');

		// Either the repo's standard setup action (which installs + builds) or an
		// explicit pnpm install satisfies the dependency requirement.
		const setupAction = mutate.indexOf('./.github/actions/setup-nodejs');
		const install = mutate.indexOf('pnpm install');
		assert.ok(
			setupAction !== -1 || install !== -1,
			'mutate job must install workspace dependencies before Stryker runs; ' +
				'without node_modules, require.resolve("@stryker-mutator/core/package.json") throws',
		);

		if (setupAction !== -1) {
			assert.ok(setupAction < mutateStep, 'dependency setup must come before the mutate step');
		}
		if (install !== -1) {
			assert.ok(install < mutateStep, 'dependency install must come before the mutate step');
		}
	});
});
