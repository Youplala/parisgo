import { dailyDate, dayNumber, parisDate, ROUNDS } from '../game-rules.mjs?v=quotidien';
import { editionUrl } from '../daily-urls.mjs';
import { verifiedChallenges } from '../challenge-config.mjs';
import { savedAttempt } from '../verified-challenge.mjs?v=quotidien';
import { readGameStorage, STORE_KEY } from '../storage.mjs?v=quotidien';

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('fr-FR');

function progressLabel(attempt) {
  const rounds = attempt?.rounds;
  if (!Array.isArray(rounds)) return 'À jouer';
  if (rounds.length < ROUNDS) return 'Reprendre';
  const score = rounds.reduce((sum, round) => sum + (Number.isFinite(round?.pts) ? round.pts : 0), 0);
  return numberFormat.format(score) + ' pts';
}

function renderHistory() {
  const today = parisDate();
  const classic = !verifiedChallenges && readGameStorage(() => localStorage.getItem(STORE_KEY)).data;
  const editions = document.getElementById('editions');
  const contents = document.createDocumentFragment();
  let month = '';
  let list;
  for (let edition = dayNumber(today); edition >= 1; edition--) {
    const isoDate = dailyDate(edition);
    const date = new Date(isoDate);
    const dateMonth = isoDate.slice(0, 7);
    if (dateMonth !== month) {
      month = dateMonth;
      const section = document.createElement('section');
      section.className = 'history-month';
      const heading = document.createElement('h2');
      heading.textContent = monthFormat.format(date);
      list = document.createElement('ol');
      section.append(heading, list);
      contents.append(section);
    }

    const item = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'history-edition';
    link.href = editionUrl(isoDate).href;
    link.toggleAttribute('data-today', isoDate === today);
    const number = document.createElement('span');
    number.className = 'history-edition-number';
    number.textContent = '#' + edition;
    const day = document.createElement('time');
    day.dateTime = isoDate;
    day.textContent = dateFormat.format(date);
    const status = document.createElement('span');
    status.className = 'history-edition-status';
    const attempt = verifiedChallenges ? savedAttempt('day:' + isoDate) : classic?.days[isoDate];
    status.textContent = progressLabel(attempt) + ' →';
    link.append(number, day, status);
    item.append(link);
    list.append(item);
  }
  editions.replaceChildren(contents);
}

renderHistory();
window.addEventListener('pageshow', (event) => { if (event.persisted) renderHistory(); });
