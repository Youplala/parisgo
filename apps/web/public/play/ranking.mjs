const number = new Intl.NumberFormat('fr-FR');
const percent = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export function placeLabel({ rank, tied }) {
  const place = number.format(rank) + (rank === 1 ? 'er' : 'e');
  return place + (tied > 1 ? ' ex æquo' : '');
}

export function position(score, count) {
  return placeLabel(score) + ' sur ' + number.format(count);
}

export function peerStats({ average, hints }, count) {
  const rate = percent.format(100 * hints / (count - 1));
  return 'Autres parties · ' + number.format(average) + ' pts en moyenne · ' + rate + ' % avec joker';
}

export function topLabel({ count, rank, tied }) {
  // Inclure tout le groupe ex æquo et arrondir vers le haut pour ne jamais surévaluer le score.
  const tenths = Math.ceil(1000 * (rank + tied - 1) / count);
  return tenths <= 500 ? 'Top ' + percent.format(tenths / 10) + ' %' : '';
}

export function rankingSummary(comparison) {
  if (!comparison?.rank) return '';
  return [topLabel(comparison), position(comparison, comparison.count) + ' parties'].filter(Boolean).join(' · ');
}

export function bestRound(rounds) {
  // À rang égal, privilégier la photo où ce rang est partagé par le moins de parties.
  return rounds.reduce((best, round, i) => {
    const previous = rounds[best];
    return round.rank < previous.rank || (round.rank === previous.rank && round.tied < previous.tied) ? i : best;
  }, 0);
}
