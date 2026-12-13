import { computeBalances } from '../lib/balances';
import { formatCents, parseEuros } from '../lib/money';
import {
  removeParticipantWithUndo,
  undoRemoval,
  UNDO_DELAY_MS,
  type PendingRemoval,
} from '../lib/removal';
import { computeSettlements } from '../lib/settlements';
import {
  deserializeState,
  emptyState,
  serializeState,
  type AppState,
} from '../lib/state';

const STORAGE_KEY = 'la-douloureuse:state';

function loadState(): AppState {
  try {
    return deserializeState(localStorage.getItem(STORAGE_KEY));
  } catch {
    return emptyState();
  }
}

function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializeState(state));
  } catch {
    // Storage may be unavailable (private mode); the app still works in memory.
  }
}

function newId(): string {
  return crypto.randomUUID();
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function mountApp(): void {
  let state = loadState();

  const participantForm = byId<HTMLFormElement>('participant-form');
  const participantName = byId<HTMLInputElement>('participant-name');
  const participantList = byId<HTMLUListElement>('participant-list');
  const participantsEmpty = byId<HTMLParagraphElement>('participants-empty');

  const expenseForm = byId<HTMLFormElement>('expense-form');
  const expenseLabel = byId<HTMLInputElement>('expense-label');
  const expenseAmount = byId<HTMLInputElement>('expense-amount');
  const expensePayer = byId<HTMLSelectElement>('expense-payer');
  const expenseParticipants = byId<HTMLDivElement>('expense-participants');
  const expenseError = byId<HTMLParagraphElement>('expense-error');
  const expenseList = byId<HTMLUListElement>('expense-list');
  const expensesEmpty = byId<HTMLParagraphElement>('expenses-empty');

  const balanceList = byId<HTMLUListElement>('balance-list');
  const balancesEmpty = byId<HTMLParagraphElement>('balances-empty');
  const settlementList = byId<HTMLUListElement>('settlement-list');
  const settlementsEmpty = byId<HTMLParagraphElement>('settlements-empty');
  const resetButton = byId<HTMLButtonElement>('reset-button');

  const undoBar = byId<HTMLDivElement>('undo-bar');
  const undoMessage = byId<HTMLParagraphElement>('undo-message');
  const undoButton = byId<HTMLButtonElement>('undo-button');

  // The undo offer lives only in memory: it is lost on reload.
  let pending: PendingRemoval | null = null;
  let undoTimer: number | undefined;

  function hideUndo(): void {
    window.clearTimeout(undoTimer);
    undoTimer = undefined;
    pending = null;
    const hadFocus = document.activeElement === undoButton;
    undoBar.hidden = true;
    undoMessage.textContent = '';
    document.body.classList.remove('has-undo-bar');
    if (hadFocus) participantName.focus();
  }

  function showUndo(offer: PendingRemoval): void {
    window.clearTimeout(undoTimer);
    pending = offer;
    undoBar.hidden = false;
    document.body.classList.add('has-undo-bar');
    // Plain text only: the participant name is user input.
    undoMessage.textContent = offer.message;
    undoButton.focus();
    undoTimer = window.setTimeout(hideUndo, UNDO_DELAY_MS);
  }

  /** Applies and saves a new state; any change cancels the current undo offer. */
  function update(next: AppState): void {
    hideUndo();
    state = next;
    saveState(state);
    render();
  }

  function removeWithUndo(participantId: string): void {
    const result = removeParticipantWithUndo(state, participantId, Date.now());
    update(result.state);
    if (result.pending) showUndo(result.pending);
  }

  function nameOf(id: string): string {
    return state.participants.find((p) => p.id === id)?.name ?? '?';
  }

  function renderParticipants(): void {
    participantList.replaceChildren(
      ...state.participants.map((participant) => {
        const item = createElement('li', 'chip');
        item.append(createElement('span', undefined, participant.name));
        const remove = createElement('button', 'chip-remove', '×');
        remove.type = 'button';
        remove.setAttribute('aria-label', `Retirer ${participant.name}`);
        remove.title = 'Retirer (supprime aussi les dépenses payées par cette personne)';
        remove.addEventListener('click', () => removeWithUndo(participant.id));
        item.append(remove);
        return item;
      }),
    );
    participantsEmpty.hidden = state.participants.length >= 2;
  }

  function renderExpenseForm(): void {
    const previousPayer = expensePayer.value;
    expensePayer.replaceChildren(
      ...state.participants.map((participant) => {
        const option = createElement('option', undefined, participant.name);
        option.value = participant.id;
        return option;
      }),
    );
    if (state.participants.some((p) => p.id === previousPayer)) {
      expensePayer.value = previousPayer;
    }

    expenseParticipants.replaceChildren(
      ...state.participants.map((participant) => {
        const label = createElement('label', 'checkbox');
        const checkbox = createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'participants';
        checkbox.value = participant.id;
        checkbox.checked = true;
        label.append(checkbox, createElement('span', undefined, participant.name));
        return label;
      }),
    );

    const disabled = state.participants.length === 0;
    for (const element of expenseForm.elements) {
      (element as HTMLInputElement).disabled = disabled;
    }
  }

  function renderExpenses(): void {
    expenseList.replaceChildren(
      ...state.expenses.map((expense) => {
        const item = createElement('li', 'expense');
        const details = createElement('div', 'expense-details');
        details.append(
          createElement('strong', undefined, expense.label),
          createElement(
            'span',
            'muted',
            `Payé par ${nameOf(expense.payerId)} · pour ${expense.participantIds.map(nameOf).join(', ')}`,
          ),
        );
        const amount = createElement('span', 'amount', formatCents(expense.amountCents));
        const remove = createElement('button', 'icon-button', '×');
        remove.type = 'button';
        remove.setAttribute('aria-label', `Supprimer la dépense ${expense.label}`);
        remove.addEventListener('click', () =>
          update({ ...state, expenses: state.expenses.filter((e) => e.id !== expense.id) }),
        );
        item.append(details, amount, remove);
        return item;
      }),
    );
    expensesEmpty.hidden = state.expenses.length > 0;
  }

  function renderSummary(): void {
    const balances = computeBalances(state.participants, state.expenses);

    balanceList.replaceChildren(
      ...state.participants.map((participant) => {
        const balance = balances[participant.id] ?? 0;
        const tone = balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'neutral';
        const item = createElement('li', 'row');
        const sign = balance > 0 ? '+' : '';
        item.append(
          createElement('span', undefined, participant.name),
          createElement('span', `amount ${tone}`, `${sign}${formatCents(balance)}`),
        );
        return item;
      }),
    );
    balancesEmpty.hidden = state.participants.length > 0;

    const settlements = computeSettlements(balances);
    settlementList.replaceChildren(
      ...settlements.map((transfer) => {
        const item = createElement('li', 'row');
        const text = createElement('span');
        text.append(
          createElement('strong', undefined, nameOf(transfer.fromId)),
          ' doit ',
          createElement('strong', 'amount', formatCents(transfer.amountCents)),
          ' à ',
          createElement('strong', undefined, nameOf(transfer.toId)),
        );
        item.append(text);
        return item;
      }),
    );
    settlementsEmpty.hidden = settlements.length > 0;
  }

  function render(): void {
    renderParticipants();
    renderExpenseForm();
    renderExpenses();
    renderSummary();
  }

  participantForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = participantName.value.trim();
    if (!name) return;
    update({ ...state, participants: [...state.participants, { id: newId(), name }] });
    participantForm.reset();
    participantName.focus();
  });

  expenseForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const label = expenseLabel.value.trim();
    const amountCents = parseEuros(expenseAmount.value);
    const participantIds = [
      ...expenseParticipants.querySelectorAll<HTMLInputElement>('input:checked'),
    ].map((input) => input.value);

    if (!label) {
      expenseError.textContent = 'Indiquez un libellé.';
      return;
    }
    if (amountCents === null) {
      expenseError.textContent = 'Montant invalide : saisissez par exemple 12,50.';
      return;
    }
    if (participantIds.length === 0) {
      expenseError.textContent = 'Choisissez au moins une personne pour partager la dépense.';
      return;
    }

    expenseError.textContent = '';
    update({
      ...state,
      expenses: [
        ...state.expenses,
        { id: newId(), label, amountCents, payerId: expensePayer.value, participantIds },
      ],
    });
    expenseLabel.value = '';
    expenseAmount.value = '';
    expenseLabel.focus();
  });

  let resetTimer: number | undefined;
  resetButton.addEventListener('click', () => {
    if (resetButton.dataset.confirm !== 'true') {
      resetButton.dataset.confirm = 'true';
      resetButton.textContent = 'Confirmer : tout effacer ?';
      resetTimer = window.setTimeout(() => {
        delete resetButton.dataset.confirm;
        resetButton.textContent = 'Tout effacer';
      }, 4000);
      return;
    }
    window.clearTimeout(resetTimer);
    delete resetButton.dataset.confirm;
    resetButton.textContent = 'Tout effacer';
    update(emptyState());
  });

  undoButton.addEventListener('click', () => {
    const restored = undoRemoval(pending, state, Date.now());
    if (restored) update(restored);
    else hideUndo();
    participantName.focus();
  });

  render();
}
