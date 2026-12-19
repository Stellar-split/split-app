export type ExpenseCategory = {
  id: string;
  name: string;
  budget: number;
};

export type Expense = {
  id: string;
  amount: number;
  categoryId: string;
  description?: string;
  date: string;
};

export type CategoryComparison = {
  categoryId: string;
  categoryName: string;
  budget: number;
  spent: number;
  remaining: number;
  overBudget: boolean;
};

export type ExpenseReport = {
  totalSpent: number;
  totalBudget: number;
  remaining: number;
  byCategory: CategoryComparison[];
  expenses: Expense[];
};

export class ExpenseTracker {
  private categories: Map<string, ExpenseCategory> = new Map();
  private expenses: Expense[] = [];
  private nextId = 1;

  addCategory(name: string, budget: number): ExpenseCategory {
    const category: ExpenseCategory = {
      id: `cat-${this.nextId++}`,
      name,
      budget,
    };
    this.categories.set(category.id, category);
    return category;
  }

  updateCategory(id: string, updates: Partial<Pick<ExpenseCategory, "name" | "budget">>): ExpenseCategory | undefined {
    const existing = this.categories.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...updates };
    this.categories.set(id, updated);
    return updated;
  }

  removeCategory(id: string): boolean {
    return this.categories.delete(id);
  }

  getCategories(): ExpenseCategory[] {
    return Array.from(this.categories.values());
  }

  logExpense(amount: number, categoryId: string, description?: string, date?: string): Expense {
    if (!this.categories.has(categoryId)) {
      throw new Error(`Unknown category: ${categoryId}`);
    }
    const expense: Expense = {
      id: `exp-${this.nextId++}`,
      amount,
      categoryId,
      description,
      date: date ?? new Date().toISOString(),
    };
    this.expenses.push(expense);
    return expense;
  }

  getExpenses(): Expense[] {
    return [...this.expenses];
  }

  compareToBudget(): CategoryComparison[] {
    return this.getCategories().map((category) => {
      const spent = this.expenses
        .filter((e) => e.categoryId === category.id)
        .reduce((sum, e) => sum + e.amount, 0);
      return {
        categoryId: category.id,
        categoryName: category.name,
        budget: category.budget,
        spent,
        remaining: category.budget - spent,
        overBudget: spent > category.budget,
      };
    });
  }

  generateReport(): ExpenseReport {
    const byCategory = this.compareToBudget();
    const totalSpent = byCategory.reduce((sum, c) => sum + c.spent, 0);
    const totalBudget = byCategory.reduce((sum, c) => sum + c.budget, 0);
    return {
      totalSpent,
      totalBudget,
      remaining: totalBudget - totalSpent,
      byCategory,
      expenses: this.getExpenses(),
    };
  }
}
