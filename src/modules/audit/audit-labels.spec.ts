import { AUDIT_ACTIONS } from './audit.catalog';
import { AUDIT_ACTION_LABELS } from './audit-labels';

it('gives every audited action a label for the exported file', () => {
  expect(Object.keys(AUDIT_ACTION_LABELS).sort()).toEqual([...AUDIT_ACTIONS].sort());
});
