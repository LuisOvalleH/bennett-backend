export interface WeightedActivityInput {
  id: string;
  maxScore: number;
  weightPercentage: number;
}

export interface WeightedTermSummaryInput {
  termId: string;
  average: number | null;
}

export interface WeightedTermInput {
  id: string;
  weightPercentage: number;
}

export function computeNormalizedScorePercentage(score: number, maxScore: number) {
  if (maxScore <= 0) {
    return 0;
  }

  return (score / maxScore) * 100;
}

export function computeWeightedActivityAverage(
  activities: WeightedActivityInput[],
  gradesByActivityId: Map<string, number>,
) {
  let weightedScore = 0;
  let appliedWeight = 0;

  for (const activity of activities) {
    const score = gradesByActivityId.get(activity.id);

    if (score === undefined || score === null) {
      continue;
    }

    const normalizedScore = computeNormalizedScorePercentage(score, activity.maxScore);
    weightedScore += (normalizedScore * activity.weightPercentage) / 100;
    appliedWeight += activity.weightPercentage;
  }

  if (appliedWeight === 0) {
    return null;
  }

  return Number(((weightedScore / appliedWeight) * 100).toFixed(2));
}

export function computeWeightedTermAverage(
  termSummaries: WeightedTermSummaryInput[],
  terms: WeightedTermInput[],
) {
  let weightedScore = 0;
  let appliedWeight = 0;

  for (const termSummary of termSummaries) {
    if (termSummary.average === null) {
      continue;
    }

    const term = terms.find((item) => item.id === termSummary.termId);

    if (!term) {
      continue;
    }

    weightedScore += (termSummary.average * term.weightPercentage) / 100;
    appliedWeight += term.weightPercentage;
  }

  if (appliedWeight === 0) {
    return null;
  }

  return Number(((weightedScore / appliedWeight) * 100).toFixed(2));
}
