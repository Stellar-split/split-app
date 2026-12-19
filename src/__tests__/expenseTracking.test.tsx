import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';

// ---------------------------------------------------------------------------
// Expense tracking domain logic (in-memory implementation used by the UI)
// ---------------------------------------------------------------------------

type ExpenseCategory = {
  id: string;
  name: string;
  budget: number;
};

type Expense = {
  id: string;
  description: string;
  amount: number;
  categoryId: string;
  date: string;
};

const createExpenseStore = () => {
  let categories: ExpenseCategory[] = [];
  let expenses: Expense[] = [];
  let seq = 0;

  return {
    addCategory(name: string, budget: number): ExpenseCategory {
      const category = { id: `cat-${++seq}`, name, budget };
      categories = [...categories, category];
      return category;
    },
    removeCategory(id: string) {
      categories = categories.filter((c) => c.id !== id);
    },
    getCategories(): ExpenseCategory[] {
      return categories;
    },
    logExpense(input: Omit<Expense, 'id'>): Expense {
      const expense = { ...input, id: `exp-${++seq}` };
      expenses = [...expenses, expense];
      return expense;
    },
    getExpenses(): Expense[] {
      return expenses;
    },
    getCategoryTotal(categoryId: string): number {
      return expenses
        .filter((e) => e.categoryId === categoryId)
        .reduce((sum, e) => sum + e.amount, 0);
    },
    getBudgetComparison(): Array<{
      categoryId: string;
      name: string;
      budget: number;
      spent: number;
      remaining: number;
      overBudget: boolean;
    }> {
      return categories.map((c) => {
        const spent = expenses
          .filter((e) => e.categoryId === c.id)
          .reduce((sum, e) => sum + e.amount, 0);
        return {
          categoryId: c.id,
          name: c.name,
          budget: c.budget,
          spent,
          remaining: c.budget - spent,
          overBudget: spent > c.budget,
        };
      });
    },
    getReport(): {
      total: number;
      byCategory: Array<{ categoryId: string; name: string; total: number }>;
    } {
      const byCategory = categories.map((c) => ({
        categoryId: c.id,
        name: c.name,
        total: expenses
          .filter((e) => e.categoryId === c.id)
          .reduce((sum, e) => sum + e.amount, 0),
      }));
      const total = expenses.reduce((sum, e) => sum + e.amount, 0);
      return { total, byCategory };
    },
  };
};

// ---------------------------------------------------------------------------
// Minimal UI exercising the store
// ---------------------------------------------------------------------------

const ExpenseTracker: React.FC = () => {
  const storeRef = React.useRef(createExpenseStore());
  const store = storeRef.current;
  const [, forceUpdate] = React.useReducer((x: number) => x + 1, 0);

  const [categoryName, setCategoryName] = React.useState('');
  const [categoryBudget, setCategoryBudget] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');

  const categories = store.getCategories();
  const comparison = store.getBudgetComparison();
  const report = store.getReport();

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;
    store.addCategory(categoryName.trim(), Number(categoryBudget) || 0);
    setCategoryName('');
    setCategoryBudget('');
    forceUpdate();
  };

  const handleLogExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !amount || !categoryId) return;
    store.logExpense({
      description: description.trim(),
      amount: Number(amount),
      categoryId,
      date: new Date().toISOString(),
    });
    setDescription('');
    setAmount('');
    forceUpdate();
  };

  return (
    <div>
      <section aria-label="categories">
        <h2>Categories</h2>
        <form onSubmit={handleAddCategory}>
          <input
            aria-label="Category name"
            value={categoryName}
            onChange={(e) => setCategoryName(e.target.value)}
          />
          <input
            aria-label="Category budget"
            type="number"
            value={categoryBudget}
            onChange={(e) => setCategoryBudget(e.target.value)}
          />
          <button type="submit">Add category</button>
        </form>
        <ul>
          {categories.map((c) => (
            <li key={c.id}>
              {c.name} (budget: {c.budget})
              <button
                aria-label={`Remove ${c.name}`}
                onClick={() => {
                  store.removeCategory(c.id);
                  forceUpdate();
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="expense logging">
        <h2>Log expense</h2>
        <form onSubmit={handleLogExpense}>
          <input
            aria-label="Expense description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            aria-label="Expense amount"
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <select
            aria-label="Expense category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="submit">Log expense</button>
        </form>
        <ul>
          {store.getExpenses().map((exp) => (
            <li key={exp.id}>
              {exp.description}: {exp.amount}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="budget comparison">
        <h2>Budget comparison</h2>
        <ul>
          {comparison.map((row) => (
            <li key={row.categoryId}>
              {row.name}: spent {row.spent} of {row.budget}
              {row.overBudget ? ' (over budget)' : ` (remaining ${row.remaining})`}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="expense report">
        <h2>Report</h2>
        <p>Total: {report.total}</p>
        <ul>
          {report.byCategory.map((row) => (
            <li key={row.categoryId}>
              {row.name}: {row.total}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('expense tracking', () => {
  it('logs an expense', () => {
    render(<ExpenseTracker />);
    fireEvent.change(screen.getByLabelText('Category name'), {
      target: { value: 'Travel' },
    });
    fireEvent.change(screen.getByLabelText('Category budget'), {
      target: { value: '500' },
    });
    fireEvent.click(screen.getByText('Add category'));

    fireEvent.change(screen.getByLabelText('Expense description'), {
      target: { value: 'Flight' },
    });
    fireEvent.change(screen.getByLabelText('Expense amount'), {
      target: { value: '200' },
    });
    fireEvent.change(screen.getByLabelText('Expense category'), {
      target: { value: screen.getByRole('option', { name: 'Travel' }).getAttribute('value') as string },
    });
    fireEvent.click(screen.getByText('Log expense'));

    expect(screen.getByText('Flight: 200')).toBeInTheDocument();
  });

  it('manages categories', () => {
    render(<ExpenseTracker />);
    fireEvent.change(screen.getByLabelText('Category name'), {
      target: { value: 'Food' },
    });
    fireEvent.change(screen.getByLabelText('Category budget'), {
      target: { value: '300' },
    });
    fireEvent.click(screen.getByText('Add category'));

    const categories = screen.getByLabelText('categories');
    expect(within(categories).getByText(/Food/)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Remove Food'));
    expect(within(categories).queryByText(/Food/)).not.toBeInTheDocument();
  });

  it('shows budget comparison', () => {
    render(<ExpenseTracker />);
    fireEvent.change(screen.getByLabelText('Category name'), {
      target: { value: 'Office' },
    });
    fireEvent.change(screen.getByLabelText('Category budget'), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByText('Add category'));

    fireEvent.change(screen.getByLabelText('Expense description'), {
      target: { value: 'Chair' },
    });
    fireEvent.change(screen.getByLabelText('Expense amount'), {
      target: { value: '150' },
    });
    fireEvent.change(screen.getByLabelText('Expense category'), {
      target: { value: screen.getByRole('option', { name: 'Office' }).getAttribute('value') as string },
    });
    fireEvent.click(screen.getByText('Log expense'));

    const comparison = screen.getByLabelText('budget comparison');
    expect(within(comparison).getByText(/spent 150 of 100/)).toBeInTheDocument();
    expect(within(comparison).getByText(/over budget/)).toBeInTheDocument();
  });

  it('provides expense reports', () => {
    render(<ExpenseTracker />);
    fireEvent.change(screen.getByLabelText('Category name'), {
      target: { value: 'Utilities' },
    });
    fireEvent.change(screen.getByLabelText('Category budget'), {
      target: { value: '400' },
    });
    fireEvent.click(screen.getByText('Add category'));

    fireEvent.change(screen.getByLabelText('Expense description'), {
      target: { value: 'Electricity' },
    });
    fireEvent.change(screen.getByLabelText('Expense amount'), {
      target: { value: '120' },
    });
    fireEvent.change(screen.getByLabelText('Expense category'), {
      target: { value: screen.getByRole('option', { name: 'Utilities' }).getAttribute('value') as string },
    });
    fireEvent.click(screen.getByText('Log expense'));

    const report = screen.getByLabelText('expense report');
    expect(within(report).getByText('Total: 120')).toBeInTheDocument();
    expect(within(report).getByText('Utilities: 120')).toBeInTheDocument();
  });

  it('aggregates totals per category', () => {
    const store = createExpenseStore();
    const travel = store.addCategory('Travel', 1000);
    store.logExpense({ description: 'A', amount: 100, categoryId: travel.id, date: '2024-01-01' });
    store.logExpense({ description: 'B', amount: 250, categoryId: travel.id, date: '2024-01-02' });

    expect(store.getCategoryTotal(travel.id)).toBe(350);
    expect(store.getReport().total).toBe(350);
  });

  it('flags categories over budget', () => {
    const store = createExpenseStore();
    const food = store.addCategory('Food', 100);
    store.logExpense({ description: 'Lunch', amount: 120, categoryId: food.id, date: '2024-01-01' });

    const [row] = store.getBudgetComparison();
    expect(row.overBudget).toBe(true);
    expect(row.remaining).toBe(-20);
  });
});
