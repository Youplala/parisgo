import { MAX_POINTS } from './scoring.mjs';

const number = new Intl.NumberFormat('fr-FR');
const pct = (value) => number.format(value) + ' %';

export function rankingSummary(comparison) {
  if (!comparison?.distribution) return '';
  if (comparison.top <= 50) return 'Top ' + pct(comparison.top);
  return comparison.ahead ? 'Devant ' + pct(comparison.ahead) + ' des autres scores' : '';
}

export function peerStats({ average, hintRate }) {
  return 'Autres parties · ' + number.format(average) + ' pts en moyenne · ' + pct(hintRate) + ' avec joker';
}

export function bestRound(rounds, stats) {
  let best = null;
  rounds.forEach(({ pts }, index) => {
    const gap = pts - stats[index].average;
    if (gap > (best?.gap ?? 0)) best = { index, gap };
  });
  return best;
}

// La même anecdote reste visible lorsqu’on revient à une manche précédente.
export function roundFact(rounds, index, stats) {
  const { pts, d, hintCost } = rounds[index];
  if (d == null) return '';
  if (stats) {
    const { average, perfectRate, hintRate, farther, overTwoKm } = stats;
    if (pts === MAX_POINTS) {
      if (!perfectRate) return 'Un sans-faute ! Aucun autre score de cette édition n’atteint 5 000 points sur cette photo.';
      return 'Sans-faute ! ' + pct(perfectRate) + ' des autres parties ont aussi décroché 5 000 points ici.';
    }
    if (index === 2 && hintRate > 0) {
      return (hintCost ? 'Vous avez pris le joker. ' : 'Vous avez joué sans indice. ')
        + 'Le joker a servi dans ' + pct(hintRate) + ' des autres parties.';
    }
    if (index === 1 && overTwoKm >= 20) {
      return 'Photo piège ! ' + pct(overTwoKm) + ' des autres repères sont à plus de 2 km du lieu.';
    }
    if (index === 4 && perfectRate > 0) {
      return pct(perfectRate) + ' des autres parties se terminent en beauté avec 5 000 points sur cette photo.';
    }
    if (index !== 3 && farther >= 50) return 'Votre repère est plus proche que ' + pct(farther) + ' des autres.';
    if (pts > average) return 'Vous marquez ' + number.format(pts - average) + ' points de plus que la moyenne sur cette photo.';
    if (overTwoKm >= 50) return 'Le lieu a donné du fil à retordre. ' + pct(overTwoKm) + ' des autres repères sont à plus de 2 km.';
    if (perfectRate > 0) return 'Sur cette photo, ' + pct(perfectRate) + ' des autres parties ont atteint les 5 000 points.';
    return 'Les 5 000 points résistent encore ! La moyenne des autres est de ' + number.format(average) + ' points.';
  }
  // Partie libre ou début d’édition : rester sur des faits tirés de la partie en cours.
  const previous = rounds.slice(0, index).filter((r) => r.d != null);
  const closest = Math.min(...previous.map((r) => r.d));
  if (previous.length && d < closest) {
    return 'Votre repère le plus précis à ce stade ! ' + number.format(closest - d) + ' m de mieux que le précédent record.';
  }
  if (pts === MAX_POINTS) return 'Pile dans le cercle des 100 m ! Vous empochez les 5 000 points.';
  if (d > 100 && !hintCost) return 'Il vous manquait ' + number.format(d - 100) + ' m pour entrer dans le cercle des 5 000 points.';
  return 'À ce stade, votre score moyen est de ' + number.format(Math.round(rounds.slice(0, index + 1)
    .reduce((sum, r) => sum + r.pts, 0) / (index + 1))) + ' points par photo.';
}
