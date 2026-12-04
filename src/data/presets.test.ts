import { describe, expect, it } from 'vitest';
import { ALLOCATION, analyzeStochasticEvaluation, fsum } from '../stochastic/consensus';
import { DEMO_EXAMPLES, STOCHASTIC_PRESETS, SYNTHETIC_DEMO_DATA } from './presets';

describe('Demo examples (fixed data only)', () => {
  it('offers the 2 job presets and the ready-made example, with unique ids', () => {
    expect(DEMO_EXAMPLES).toHaveLength(STOCHASTIC_PRESETS.length + 1);
    expect(new Set(DEMO_EXAMPLES.map((e) => e.id)).size).toBe(DEMO_EXAMPLES.length);
    expect(DEMO_EXAMPLES.at(-1)?.matrices).toEqual(SYNTHETIC_DEMO_DATA.input.matrices);
  });

  for (const example of DEMO_EXAMPLES) {
    describe(example.title, () => {
      it('has a belief tensor shaped [evaluator][candidate][criterion][grade]', () => {
        expect(example.matrices).toHaveLength(example.evaluators.length);
        for (const perEvaluator of example.matrices) {
          expect(perEvaluator).toHaveLength(example.candidates.length);
          for (const perCandidate of perEvaluator) {
            expect(perCandidate).toHaveLength(example.criteria.length);
            for (const cell of perCandidate) {
              expect(cell).toHaveLength(example.grades.length);
            }
          }
        }
      });

      it('keeps every cell a valid partial belief and has explicit missing evidence (NOUL)', () => {
        let cellsWithNoul = 0;
        for (const perEvaluator of example.matrices) {
          for (const perCandidate of perEvaluator) {
            for (const cell of perCandidate) {
              for (const mass of cell) {
                expect(mass).toBeGreaterThanOrEqual(0);
              }
              const assigned = fsum(cell);
              expect(assigned).toBeLessThanOrEqual(1 + 1e-9);
              if (1 - assigned > 1e-9) cellsWithNoul += 1;
            }
          }
        }
        expect(cellsWithNoul).toBeGreaterThan(0);
      });

      it('runs the consensus engine without errors', () => {
        const result = analyzeStochasticEvaluation({
          input: {
            matrices: example.matrices,
            alpha: 0.5,
            threshold: 0.8,
            trials: 1000,
            seed: 42,
            allocation: { ...ALLOCATION },
          },
          attributeWeights: example.criteria.map((c) => c.weight),
          gradeUtilities: example.gradeUtilities,
        });
        expect(result.candidates).toHaveLength(example.candidates.length);
      });
    });
  }
});
