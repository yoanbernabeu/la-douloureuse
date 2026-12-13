export interface Participant {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  label: string;
  amountCents: number;
  payerId: string;
  participantIds: string[];
}

export interface Transfer {
  fromId: string;
  toId: string;
  amountCents: number;
}
