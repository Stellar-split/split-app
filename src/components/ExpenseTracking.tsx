import React, { useMemo, useState } from 'react';

export interface Expense {
  id: string;
  description: string;
  amount: number;
  category: string;
  date: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  budget: number;
}

export interface ExpenseTrackingProps {
  initialExpenses?: Expense[];
  initialCategories?: ExpenseCategory[];
  onExpenseAdded?: (expense: Expense) => void;
  onCategoryAdded?: (category: ExpenseCategory) => void;
}

const DEFAULT_CATEGORIES: ExpenseCategory[] = [
  { id: 'cat-general', name: 'General', budget: 1000 },
  { id: 'cat-food', name: 'Food', budget: 500 },
  { id: 'cat-transport', name: 'Transport', budget: 300 },
];

const formatCurrency = (value: number): string =>
  `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const ExpenseTracking: React.FC<ExpenseTrackingProps> = ({
  initialExpenses = [],
  initialCategories = DEFAULT_CATEGORIES,
  onExpenseAdded,
  onCategoryAdded,
}) => {
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [categories, setCategories] = useState<ExpenseCategory[]>(initialCategories);

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(initialCategories[0]?.id ?? '');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryBudget, setNewCategoryBudget] = useState('');

  const categoryNameById = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((c) => {
      map[c.id] = c.name;
    });
    return map;
  }, [categories]);

  const totalsByCategory = useMemo(() => {
    const totals: Record<string, number> = {};
    expenses.forEach((expense) => {
      totals[expense.category] = (totals[expense.category] ?? 0) + expense.amount;
    });
    return totals;
  }, [expenses]);

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, expense) => sum + expense.amount, 0),
    [expenses],
  );

  const totalBudget = useMemo(
    () => categories.reduce((sum, category) => sum + category.budget, 0),
    [categories],
  );

  const handleAddExpense = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!description.trim() || Number.isNaN(parsedAmount) || parsedAmount <= 0 || !categoryId) {
      return;
    }
    const expense: Expense = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      description: description.trim(),
      amount: parsedAmount,
      category: categoryId,
      date,
    };
    setExpenses((prev) => [...prev, expense]);
    onExpenseAdded?.(expense);
    setDescription('');
    setAmount('');
  };

  const handleAddCategory = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedBudget = parseFloat(newCategoryBudget);
    if (!newCategoryName.trim() || Number.isNaN(parsedBudget) || parsedBudget < 0) {
      return;
    }
    const category: ExpenseCategory = {
      id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: newCategoryName.trim(),
      budget: parsedBudget,
    };
    setCategories((prev) => [...prev, category]);
    onCategoryAdded?.(category);
    setNewCategoryName('');
    setNewCategoryBudget('');
  };

  return (
    <div className="expense-tracking">
      <h2>Expense Tracking</h2>

      <section aria-label="Log expense">
        <h3>Log Expense</h3>
        <form onSubmit={handleAddExpense}>
          <input
            type="text"
            placeholder="Description"
            aria-label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            type="number"
            placeholder="Amount"
            aria-label="Amount"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <select
            aria-label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <button type="submit">Add Expense</button>
        </form>
      </section>

      <section aria-label="Manage categories">
        <h3>Categories</h3>
        <form onSubmit={handleAddCategory}>
          <input
            type="text"
            placeholder="Category name"
            aria-label="Category name"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
          />
          <input
            type="number"
            placeholder="Budget"
            aria-label="Category budget"
            min="0"
            step="0.01"
            value={newCategoryBudget}
            onChange={(e) => setNewCategoryBudget(e.target.value)}
          />
          <button type="submit">Add Category</button>
        </form>
      </section>

      <section aria-label="Budget comparison">
        <h3>Budget Comparison</h3>
        <p>
          Total spent: {formatCurrency(totalExpenses)} / Total budget: {formatCurrency(totalBudget)}
        </p>
        <ul>
          {categories.map((category) => {
            const spent = totalsByCategory[category.id] ?? 0;
            const remaining = category.budget - spent;
            return (
              <li key={category.id}>
                {category.name}: spent {formatCurrency(spent)} of {formatCurrency(category.budget)} (
                {remaining >= 0
                  ? `${formatCurrency(remaining)} remaining`
                  : `${formatCurrency(Math.abs(remaining))} over budget`}
                )
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Expense reports">
        <h3>Expense Reports</h3>
        {expenses.length === 0 ? (
          <p>No expenses logged yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <td>{expense.date}</td>
                  <td>{expense.description}</td>
                  <td>{categoryNameById[expense.category] ?? expense.category}</td>
                  <td>{formatCurrency(expense.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
};

export default ExpenseTracking;
