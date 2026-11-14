import { TASK_TYPES } from '../../core/common/constants';
import { taskOrder } from './tasks.service';

describe('taskOrder', () => {
    it('always returns every task type exactly once', () => {
        for (let i = 0; i < 200; i++) {
            expect([...taskOrder()].sort()).toEqual([...TASK_TYPES].sort());
        }
    });

    it('puts statement first for a low roll and review first for a high roll', () => {
        expect(taskOrder(() => 0)[0]).toBe('statement');
        expect(taskOrder(() => 0.99)[0]).toBe('review');
    });

    it('roughly follows TASK_WEIGHTS for the first pick', () => {
        const counts = { statement: 0, qa: 0, review: 0 };
        for (let i = 0; i < 20000; i++) counts[taskOrder()[0]]++;
        expect(counts.statement / 20000).toBeCloseTo(0.5, 1);
        expect(counts.qa / 20000).toBeCloseTo(0.35, 1);
        expect(counts.review / 20000).toBeCloseTo(0.15, 1);
    });
});
