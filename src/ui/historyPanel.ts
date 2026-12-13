import type { HistoryEntry, Player } from '../engine/types';

export function renderHistoryPanel(
  panel: HTMLElement,
  history: readonly HistoryEntry[],
  startingPlayer: Player,
): void {
  panel.replaceChildren();

  const header = document.createElement('div');
  header.className = 'history-header';
  const title = document.createElement('h2');
  title.className = 'history-title';
  title.textContent = 'Move History';
  const count = document.createElement('span');
  count.className = 'history-count';
  const plyCount = history.length;
  count.textContent = plyCount === 1 ? '1 move' : `${plyCount} moves`;
  header.append(title, count);
  panel.appendChild(header);

  if (plyCount === 0) {
    const empty = document.createElement('p');
    empty.className = 'history-empty';
    empty.textContent = 'No moves yet';
    panel.appendChild(empty);
    return;
  }

  const firstLabel = startingPlayer === 'human' ? 'You' : 'Machine';
  const secondLabel = startingPlayer === 'human' ? 'Machine' : 'You';

  const colHeaders = document.createElement('div');
  colHeaders.className = 'history-columns';
  for (const label of ['#', firstLabel, secondLabel]) {
    const col = document.createElement('span');
    col.className = 'history-col-header';
    col.textContent = label;
    colHeaders.appendChild(col);
  }
  panel.appendChild(colHeaders);

  const list = document.createElement('ol');
  list.className = 'history-list';
  list.tabIndex = 0;
  list.setAttribute('aria-label', 'Move list');

  for (let i = 0; i < plyCount; i += 2) {
    const first = history[i];
    const second = history[i + 1];
    if (!first) continue;

    const row = document.createElement('li');
    row.className = 'history-row';

    const num = document.createElement('span');
    num.className = 'history-turn-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;

    const firstMove = document.createElement('span');
    firstMove.className = 'history-move';
    firstMove.textContent = first.notation;

    const secondMove = document.createElement('span');
    secondMove.className = 'history-move';
    secondMove.textContent = second ? second.notation : '—';

    row.append(num, firstMove, secondMove);
    list.appendChild(row);
  }

  panel.appendChild(list);
  list.scrollTop = list.scrollHeight;
}
