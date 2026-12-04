import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, FlaskConical, Users } from 'lucide-react';
import {
  ALLOCATION,
  analyzeStochasticEvaluation,
  type StochasticEvaluationResult,
} from '../stochastic/consensus';
import {
  DEMO_EXAMPLES,
  type StochasticCandidate,
  type StochasticCriterion,
  type StochasticEvaluator as EvaluatorConfig,
  type StochasticPreset,
} from '../data/presets';
import { formatDecimal, formatPercent } from '../lib/format';
import { AlertBanner, PillButton, StepBadge, SurfaceCard } from './ui';
import { BeliefMatrixModal } from './BeliefMatrixModal';
import { ConsensusResults } from './ConsensusResults';

interface EvaluationSession {
  exampleId: string;
  originalMatrices: number[][][][];
  workingMatrices: number[][][][];
}

function cloneTensor(tensor: number[][][][]): number[][][][] {
  return tensor.map((evalMat) =>
    evalMat.map((candRow) => candRow.map((cell) => [...cell])),
  );
}

function cloneCriteria(items: readonly StochasticCriterion[]): StochasticCriterion[] {
  return items.map((c) => ({ ...c }));
}

function buildLinearUtilities(count: number): number[] {
  if (count <= 1) return [0];
  return Array.from({ length: count }, (_, idx) =>
    Number((idx / (count - 1)).toFixed(4)),
  );
}

function validateStrictUtilities(utilities: readonly number[]): string | null {
  if (utilities.length < 2) return 'A escala precisa ter pelo menos 2 níveis.';
  for (let n = 0; n < utilities.length; n += 1) {
    const val = utilities[n];
    if (!Number.isFinite(val) || val < 0 || val > 1) {
      return `A pontuação do nível #${n + 1} deve estar entre 0 e 100 pontos.`;
    }
    if (n > 0 && val <= utilities[n - 1]) {
      return 'As pontuações dos níveis devem ser crescentes do menor para o maior.';
    }
  }
  return null;
}

function tensorsDiffer(a: number[][][][], b: number[][][][]): boolean {
  if (a.length !== b.length) return true;
  for (let k = 0; k < a.length; k += 1) {
    if (a[k].length !== b[k].length) return true;
    for (let i = 0; i < a[k].length; i += 1) {
      if (a[k][i].length !== b[k][i].length) return true;
      for (let j = 0; j < a[k][i].length; j += 1) {
        if (a[k][i][j].length !== b[k][i][j].length) return true;
        for (let n = 0; n < a[k][i][j].length; n += 1) {
          if (Math.abs(a[k][i][j][n] - b[k][i][j][n]) > 1e-6) return true;
        }
      }
    }
  }
  return false;
}

function sessionFor(example: StochasticPreset): EvaluationSession {
  return {
    exampleId: example.id,
    originalMatrices: cloneTensor(example.matrices),
    workingMatrices: cloneTensor(example.matrices),
  };
}

const AGREEMENT_PRESETS = [
  {
    value: 0.7,
    label: 'Flexível (70%)',
    description: 'Mais tolerante a diferenças entre avaliadores',
  },
  {
    value: 0.8,
    label: 'Equilibrado (80%)',
    description: 'Recomendado para a maioria das vagas',
  },
  {
    value: 0.9,
    label: 'Rigoroso (90%)',
    description: 'Exige forte alinhamento de toda a banca',
  },
] as const;

const DEFAULT_ALPHA = 0.5;
const DEFAULT_THRESHOLD = 0.8;
const DEFAULT_TRIALS = 4000;
const DEFAULT_SEED = 42;

/**
 * Read-only explorer of the fixed demo examples. Visitors switch examples and adjust the
 * analysis parameters; they cannot enter their own jobs, candidates, criteria or evaluators.
 */
export function StochasticEvaluator({ exploreDemoNonce = 0 }: { exploreDemoNonce?: number }) {
  const alphaId = useId();
  const thresholdId = useId();
  const trialsId = useId();
  const seedId = useId();
  const resultsSectionRef = useRef<HTMLDivElement>(null);

  const scrollToResults = useCallback(() => {
    window.requestAnimationFrame(() => {
      resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const initialExample = DEMO_EXAMPLES[0];
  const [example, setExample] = useState<StochasticPreset>(initialExample);
  const [selectedCandidateIdx, setSelectedCandidateIdx] = useState(0);
  const [criteria, setCriteria] = useState<StochasticCriterion[]>(() =>
    cloneCriteria(initialExample.criteria),
  );
  const [gradeUtilities, setGradeUtilities] = useState<number[]>(() => [
    ...initialExample.gradeUtilities,
  ]);

  // Analysis parameters
  const [alpha, setAlpha] = useState<number>(DEFAULT_ALPHA);
  const [threshold, setThreshold] = useState<number>(DEFAULT_THRESHOLD);
  const [trials, setTrials] = useState<1000 | 4000 | 10000>(DEFAULT_TRIALS);
  const [seed, setSeed] = useState<number>(DEFAULT_SEED);

  const [session, setSession] = useState<EvaluationSession>(() => sessionFor(initialExample));
  const [beliefModalOpen, setBeliefModalOpen] = useState(false);

  const candidates: readonly StochasticCandidate[] = example.candidates;
  const grades: readonly string[] = example.grades;
  const evaluators: readonly EvaluatorConfig[] = example.evaluators;

  useEffect(() => {
    if (exploreDemoNonce > 0) scrollToResults();
  }, [exploreDemoNonce, scrollToResults]);

  const totalWeight = useMemo(
    () => criteria.reduce((sum, c) => sum + Math.max(0, c.weight), 0),
    [criteria],
  );

  const normalizedWeights = useMemo(() => {
    if (criteria.length === 0) return [];
    if (totalWeight <= 0) return criteria.map(() => 1 / criteria.length);
    return criteria.map((c) => Math.max(0, c.weight) / totalWeight);
  }, [criteria, totalWeight]);

  const utilityValidationError = useMemo(
    () => validateStrictUtilities(gradeUtilities),
    [gradeUtilities],
  );

  const safeCandIdx = Math.min(selectedCandidateIdx, Math.max(0, candidates.length - 1));

  const hasReviewerEdits = useMemo(
    () => tensorsDiffer(session.originalMatrices, session.workingMatrices),
    [session],
  );

  const evaluationResult: {
    result: StochasticEvaluationResult | null;
    error: string | null;
  } = useMemo(() => {
    try {
      const res = analyzeStochasticEvaluation({
        input: {
          matrices: session.workingMatrices,
          alpha,
          threshold,
          trials,
          seed: Number.isInteger(seed) && seed >= 0 ? seed : DEFAULT_SEED,
          allocation: { ...ALLOCATION },
        },
        attributeWeights:
          totalWeight > 0 ? normalizedWeights : example.criteria.map((c) => Math.max(0, c.weight)),
        gradeUtilities: utilityValidationError === null ? gradeUtilities : example.gradeUtilities,
      });
      return { result: res, error: null };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Não foi possível calcular o resultado.',
      };
    }
  }, [
    session,
    example,
    alpha,
    threshold,
    trials,
    seed,
    totalWeight,
    normalizedWeights,
    utilityValidationError,
    gradeUtilities,
  ]);

  const handleSelectExample = (exampleId: string) => {
    if (example.id === exampleId) return;
    const next = DEMO_EXAMPLES.find((e) => e.id === exampleId);
    if (!next) return;
    setExample(next);
    setSelectedCandidateIdx(0);
    setCriteria(cloneCriteria(next.criteria));
    setGradeUtilities([...next.gradeUtilities]);
    setSession(sessionFor(next));
    setBeliefModalOpen(false);
  };

  const restoreOriginals = () =>
    setSession((prev) => ({ ...prev, workingMatrices: cloneTensor(prev.originalMatrices) }));

  const activeCandidate = candidates[safeCandIdx];

  return (
    <div className="min-w-0 space-y-6 pb-10">
      {/* Top Bar */}
      <div className="flex flex-col gap-4 border-b border-[var(--sq-rule)] pb-5">
        <div className="max-w-3xl space-y-1.5">
          <h2 className="font-display text-xl font-bold tracking-tight text-[var(--sq-content-primary)] sm:text-2xl">
            Avaliação Comparativa de Candidatos
          </h2>
          <p className="text-sm leading-relaxed text-[var(--sq-content-secondary)]">
            Explore exemplos prontos de uma banca com diferentes pontos de vista. Veja onde faltam
            informações no currículo e o nível de acordo antes da decisão. Esta demonstração
            mostra só exemplos fixos: não é possível incluir vagas, candidatos ou avaliadores.
          </p>
        </div>

        {/* Example Pills */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Exemplos">
          <span className="text-xs font-semibold text-[var(--sq-content-secondary)]">
            Exemplos:
          </span>
          {DEMO_EXAMPLES.map((item) => (
            <PillButton
              key={item.id}
              active={example.id === item.id}
              aria-pressed={example.id === item.id}
              onClick={() => handleSelectExample(item.id)}
              title={item.subtitle}
            >
              {item.id === 'exemplo-pronto' ? <FlaskConical className="h-3.5 w-3.5" /> : null}
              <span>{item.title}</span>
            </PillButton>
          ))}
        </div>
      </div>

      {/* PASSO 1 (Azul): Vaga, Candidatos e Critérios */}
      <SurfaceCard focusTone="blue" className="min-w-0 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <StepBadge step={1} tone="blue" />
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--sq-content-primary)]">
                Vaga, Candidatos e Critérios
              </h2>
              <p className="text-xs text-[var(--sq-content-secondary)]">
                Dados do exemplo (somente leitura). Você pode ajustar a importância de cada
                critério.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[var(--sq-rule)] bg-[var(--sq-surface-secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sq-content-secondary)]">
            {candidates.length} {candidates.length === 1 ? 'candidato' : 'candidatos'} ·{' '}
            {criteria.length} {criteria.length === 1 ? 'critério' : 'critérios'}
          </span>
        </div>

        <div className="space-y-6">
          {/* Job Description */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-[var(--sq-content-primary)]">
              Descrição da Vaga e Requisitos
            </h3>
            <div className="max-h-56 overflow-y-auto whitespace-pre-line rounded-[8px] border border-[var(--sq-rule)] bg-[var(--sq-surface-secondary)] p-3 text-sm leading-relaxed text-[var(--sq-content-primary)]">
              {example.vagaTexto}
            </div>
          </div>

          {/* Candidates */}
          <div className="space-y-3 rounded-[10px] border border-[var(--sq-rule)] bg-[var(--sq-surface-primary)] p-4">
            <h3 className="text-sm font-semibold text-[var(--sq-content-primary)]">
              Candidatos ({candidates.length})
            </h3>

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Candidatos">
              {candidates.map((cand, idx) => (
                <PillButton
                  key={cand.id}
                  role="tab"
                  aria-selected={safeCandIdx === idx}
                  active={safeCandIdx === idx}
                  onClick={() => setSelectedCandidateIdx(idx)}
                >
                  {cand.name}
                </PillButton>
              ))}
            </div>

            {activeCandidate ? (
              <div className="space-y-2 border-t border-[var(--sq-rule)] pt-3" role="tabpanel">
                <p className="text-sm font-semibold text-[var(--sq-content-primary)]">
                  {activeCandidate.name}
                </p>
                {activeCandidate.summary ? (
                  <p className="text-xs text-[var(--sq-content-secondary)]">
                    {activeCandidate.summary}
                  </p>
                ) : null}
                <div className="max-h-56 overflow-y-auto whitespace-pre-line rounded-[8px] border border-[var(--sq-rule)] bg-[var(--sq-surface-secondary)] p-3 text-sm leading-relaxed text-[var(--sq-content-primary)]">
                  {activeCandidate.dossier}
                </div>
              </div>
            ) : null}
          </div>

          {/* Criteria */}
          <div className="space-y-3 rounded-[10px] border border-[var(--sq-rule)] bg-[var(--sq-surface-primary)] p-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--sq-content-primary)]">
                Critérios da Vaga ({criteria.length})
              </h3>
              <p className="text-[11px] text-[var(--sq-content-secondary)]">
                Ajuste a importância de cada critério. Os percentuais são equilibrados
                automaticamente para somar 100%.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {criteria.map((crit, j) => {
                const normW = normalizedWeights[j] ?? 0;
                return (
                  <div
                    key={crit.id}
                    className="rounded-[8px] border border-[var(--sq-rule)] bg-[var(--sq-surface-raised)] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="min-w-0 flex-1 text-xs font-semibold text-[var(--sq-content-primary)]">
                        {crit.label}
                      </p>
                      <span className="rounded-full border border-[var(--sq-rule)] bg-[var(--sq-surface-secondary)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--sq-content-primary)]">
                        Peso: {formatPercent(normW, 0)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-[var(--sq-content-secondary)]">
                      {crit.description}
                    </p>

                    <div className="mt-2.5 flex min-w-0 items-center gap-3">
                      <span className="shrink-0 text-[11px] text-[var(--sq-content-secondary)]">
                        Importância
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={crit.weight}
                        aria-label={`Importância do critério ${crit.label}`}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setCriteria((prev) =>
                            prev.map((c, idx) => (idx === j ? { ...c, weight: val } : c)),
                          );
                        }}
                        className="min-w-0 flex-1"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Scale Points */}
          <details className="group rounded-[10px] border border-[var(--sq-rule)] bg-[var(--sq-surface-primary)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-xs font-semibold text-[var(--sq-content-primary)] select-none">
              <span>Pontuação da escala de notas ({grades.join(' → ')})</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--sq-content-secondary)] transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-[var(--sq-rule)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--sq-content-secondary)]">
                  Os níveis do exemplo são fixos. A pontuação ao lado (0 a 100) define o valor de
                  cada nível.
                </p>
                <PillButton
                  variant="ghost"
                  onClick={() => setGradeUtilities(buildLinearUtilities(grades.length))}
                >
                  Distribuir igualmente
                </PillButton>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {grades.map((gradeLabel, n) => (
                  <div
                    key={`grade-${n}`}
                    className="flex min-w-0 items-center gap-2 rounded-[8px] border border-[var(--sq-rule)] bg-[var(--sq-surface-raised)] p-2"
                  >
                    <span className="shrink-0 font-mono text-[11px] text-[var(--sq-content-secondary)]">
                      #{n + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-xs text-[var(--sq-content-primary)]">
                      {gradeLabel}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={5}
                        value={Math.round((gradeUtilities[n] ?? 0) * 100)}
                        aria-label={`Pontuação do nível ${gradeLabel}`}
                        onChange={(e) => {
                          const val = Number(e.target.value) / 100;
                          setGradeUtilities((prev) =>
                            prev.map((u, idx) =>
                              idx === n ? (Number.isFinite(val) ? val : 0) : u,
                            ),
                          );
                        }}
                        className="sq-input w-16 px-2 py-1 font-mono text-xs tabular-nums"
                      />
                      <span className="text-[11px] text-[var(--sq-content-secondary)]">pts</span>
                    </div>
                  </div>
                ))}
              </div>

              {utilityValidationError ? (
                <AlertBanner tone="error">{utilityValidationError}</AlertBanner>
              ) : null}
            </div>
          </details>
        </div>
      </SurfaceCard>

      {/* PASSO 2 (Laranja): Banca de Avaliadores */}
      <SurfaceCard focusTone="orange" className="min-w-0 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <StepBadge step={2} tone="orange" />
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--sq-content-primary)]">
                Banca de Avaliadores
              </h2>
              <p className="text-xs text-[var(--sq-content-secondary)]">
                {evaluators.length} perfis com pontos de vista diferentes avaliam os candidatos.
                Ajuste a análise do acordo da banca.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {/* Evaluators grid */}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {evaluators.map((evalr, k) => (
              <div
                key={evalr.id}
                className="min-w-0 rounded-[10px] border border-[var(--sq-rule)] bg-[var(--sq-surface-primary)] p-3.5"
              >
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[var(--sq-content-secondary)]">
                  <Users className="h-3.5 w-3.5 text-[var(--accent-orange)]" />
                  <span>Avaliador #{k + 1}</span>
                </div>
                <p className="text-xs font-semibold text-[var(--sq-content-primary)]">
                  {evalr.name}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--sq-content-secondary)]">
                  {evalr.role}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--sq-content-secondary)]">
                  {evalr.focusPrompt}
                </p>
              </div>
            ))}
          </div>

          {/* Agreement Target selector */}
          <div className="space-y-2.5 rounded-[10px] border border-[var(--sq-rule)] bg-[var(--sq-surface-primary)] p-4">
            <div>
              <p className="text-xs font-semibold text-[var(--sq-content-primary)]">
                Nível de exigência de acordo da banca
              </p>
              <p className="text-[11px] text-[var(--sq-content-secondary)]">
                Define o quanto os avaliadores precisam concordar entre si para considerarmos um
                bom consenso (atualiza os resultados na hora).
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="Nível de exigência de acordo da banca"
              className="grid gap-2 sm:grid-cols-3"
            >
              {AGREEMENT_PRESETS.map((preset) => {
                const selected = Math.abs(threshold - preset.value) < 0.001;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setThreshold(preset.value)}
                    className={`cursor-pointer rounded-[8px] border p-3 text-left transition ${
                      selected
                        ? 'border-[var(--accent-orange)] bg-[var(--accent-orange-soft)]'
                        : 'border-[var(--sq-rule)] bg-[var(--sq-surface-raised)] hover:border-[var(--sq-rule-strong)]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[var(--sq-content-primary)]">
                      {preset.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--sq-content-secondary)]">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Advanced Analysis Options */}
          <details className="group rounded-[10px] border border-[var(--sq-rule)] bg-[var(--sq-surface-primary)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-xs font-semibold text-[var(--sq-content-primary)] select-none">
              <span>Opções avançadas de análise</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--sq-content-secondary)] transition-transform group-open:rotate-180" />
            </summary>

            <div className="grid gap-4 border-t border-[var(--sq-rule)] p-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor={thresholdId}
                    className="font-medium text-[var(--sq-content-primary)]"
                  >
                    Meta de acordo personalizada
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-[var(--accent-orange)]">
                    {formatPercent(threshold, 0)}
                  </span>
                </div>
                <input
                  id={thresholdId}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={alphaId} className="font-medium text-[var(--sq-content-primary)]">
                    Equilíbrio da divergência (α)
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-[var(--accent-orange)]">
                    {formatDecimal(alpha, 2)}
                  </span>
                </div>
                <input
                  id={alphaId}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={alpha}
                  onChange={(e) => setAlpha(Number(e.target.value))}
                  className="w-full"
                />
                <p className="text-[11px] text-[var(--sq-content-secondary)]">
                  Padrão 0,50 equilibra diferença de notas e grau de incerteza.
                </p>
              </div>

              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor={trialsId}
                  className="block text-xs font-medium text-[var(--sq-content-primary)]"
                >
                  Precisão da simulação
                </label>
                <select
                  id={trialsId}
                  value={trials}
                  onChange={(e) => setTrials(Number(e.target.value) as 1000 | 4000 | 10000)}
                  className="sq-input sq-input--orange px-3 py-1.5 text-xs"
                >
                  <option value={1000}>Rápida (1.000 cenários)</option>
                  <option value={4000}>Padrão (4.000 cenários)</option>
                  <option value={10000}>Alta precisão (10.000 cenários)</option>
                </select>
              </div>

              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor={seedId}
                  className="block text-xs font-medium text-[var(--sq-content-primary)]"
                >
                  Semente de reprodutibilidade
                </label>
                <input
                  id={seedId}
                  type="number"
                  min={0}
                  step={1}
                  value={seed}
                  onChange={(e) => {
                    const v = Math.trunc(Number(e.target.value));
                    setSeed(Number.isFinite(v) && v >= 0 ? v : 0);
                  }}
                  className="sq-input sq-input--orange px-3 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
            </div>
          </details>
        </div>
      </SurfaceCard>

      {evaluationResult.error ? (
        <AlertBanner tone="error" title="Erro ao calcular o resultado">
          {evaluationResult.error}
        </AlertBanner>
      ) : null}

      {/* PASSO 3 (Verde): Resultado e Acordo da Banca */}
      <div ref={resultsSectionRef} className="scroll-mt-20">
        <SurfaceCard focusTone="green" className="min-w-0 p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <StepBadge step={3} tone="green" />
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--sq-content-primary)]">
                  Resultado e Acordo da Banca
                </h2>
                <p className="text-xs text-[var(--sq-content-secondary)]">
                  Ranking de candidatos, nível de acordo entre os avaliadores e pontos que merecem
                  atenção na entrevista.
                </p>
              </div>
            </div>
          </div>

          {evaluationResult.result ? (
            <ConsensusResults
              evaluation={evaluationResult.result}
              sourceMode="synthetic-local"
              apiTelemetry={null}
              vagaTexto={example.vagaTexto}
              candidates={example.candidates}
              criteria={example.criteria}
              grades={example.grades}
              evaluators={example.evaluators}
              originalMatrices={session.originalMatrices}
              workingMatrices={session.workingMatrices}
              hasReviewerEdits={hasReviewerEdits}
              onOpenBeliefModal={() => setBeliefModalOpen(true)}
              onRestoreOriginals={restoreOriginals}
            />
          ) : null}
        </SurfaceCard>
      </div>

      <BeliefMatrixModal
        key={session.exampleId}
        open={beliefModalOpen}
        onClose={() => setBeliefModalOpen(false)}
        evaluators={example.evaluators}
        candidates={example.candidates}
        criteria={example.criteria}
        grades={example.grades}
        originalMatrices={session.originalMatrices}
        workingMatrices={session.workingMatrices}
        onApplyMatrices={(nextMatrices) =>
          setSession((prev) => ({ ...prev, workingMatrices: cloneTensor(nextMatrices) }))
        }
        onRestoreOriginals={restoreOriginals}
      />
    </div>
  );
}
