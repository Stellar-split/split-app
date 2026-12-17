export type ExpenseCategory =
  | 'food'
  | 'transport'
  | 'housing'
  | 'utilities'
  | 'entertainment'
  | 'healthcare'
  | 'education'
  | 'shopping'
  | 'other';

export interface Expense {
  id: string;
  amount: number;
  category: ExpenseCategory;
  description: string;
  date: string;
  merchant?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseCategorySummary {
  category: ExpenseCategory;
  total: number;
  count: number;
  percentage: number;
}

export interface BudgetComparison {
  category: ExpenseCategory;
  budgeted: number;
  spent: number;
  remaining: number;
  percentageUsed: number;
  status: 'under' | 'on-track' | 'over';
}

export interface ExpenseReport {
  period: {
    start: string;
    end: string;
  };
  totalSpent: number;
  totalBudget: number;
  totalRemaining: number;
  expenseCount: number;
  averageExpense: number;
  byCategory: ExpenseCategorySummary[];
  budgetComparisons: BudgetComparison[];
  topCategory: ExpenseCategorySummary | null;
}

export interface ExpenseFilter {
  startDate?: string;
  endDate?: string;
  categories?: ExpenseCategory[];
  minAmount?: number;
  maxAmount?: number;
  search?: string;
}

export interface ExpenseBudget {
  category: ExpenseCategory;
  limit: number;
  period: 'monthly' | 'weekly' | 'yearly';
}

export interface ExpenseTrackingState {
  expenses: Expense[];
  budgets: ExpenseBudget[];
  categories: ExpenseCategory[];
  loading: boolean;
  error: string | null;
}
