// Guide me in the hub (0016): one step file a workflow (flows/*.json). The steps name data-guide="..." elements on the
// live screens; flows.test.ts checks every name is there. docs/guide-me-coverage.md lists the coverage.
import type { Flow } from '../../../../packages/kit/src/guide-me/engine.ts';
import approve from './flows/hub-approve.json';
import closeTodo from './flows/hub-close-todo.json';
import reportBug from './flows/hub-report-bug.json';

export const FLOWS: Flow[] = [approve, closeTodo, reportBug] as Flow[];
