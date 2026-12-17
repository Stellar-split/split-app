import { Page, Locator } from '@playwright/test';

export class InvoiceDetailPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly statusBadge: Locator;
  readonly payButton: Locator;
  readonly fundingProgress: Locator;
  readonly recipientList: Locator;
  readonly paymentList: Locator;
  readonly editButton: Locator;
  readonly verifyButton: Locator;
  readonly copyButton: Locator;
  readonly shareButton: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly amountField: Locator;
  readonly descriptionField: Locator;
  readonly dueDateField: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /Invoice #/ });
    this.statusBadge = page.locator('[aria-label*="Status:"]');
    this.payButton = page.locator('button:has-text("Pay")').first();
    this.fundingProgress = page.locator('[role="progressbar"]');
    this.recipientList = page.locator('ul[aria-label="Recipient list"]');
    this.paymentList = page.locator('ul[aria-label="Payment list"]');
    this.editButton = page.getByRole('button', { name: /Edit/i });
    this.verifyButton = page.getByRole('button', { name: /Verify/i });
    this.copyButton = page.getByRole('button', { name: /Copy/i });
    this.shareButton = page.getByRole('button', { name: /Share/i });
    this.saveButton = page.getByRole('button', { name: /Save/i });
    this.cancelButton = page.getByRole('button', { name: /Cancel/i });
    this.amountField = page.getByLabel(/Amount/i);
    this.descriptionField = page.getByLabel(/Description/i);
    this.dueDateField = page.getByLabel(/Due date/i);
  }

  async goto(id: string) {
    await this.page.goto(`/invoice/${id}`);
  }

  async clickPay() {
    await this.payButton.click();
  }

  async clickEdit() {
    await this.editButton.click();
  }

  async clickVerify() {
    await this.verifyButton.click();
  }

  async clickCopy() {
    await this.copyButton.click();
  }

  async clickShare() {
    await this.shareButton.click();
  }

  async editInvoice(details: { amount?: string; description?: string; dueDate?: string }) {
    await this.clickEdit();
    if (details.amount !== undefined) {
      await this.amountField.fill(details.amount);
    }
    if (details.description !== undefined) {
      await this.descriptionField.fill(details.description);
    }
    if (details.dueDate !== undefined) {
      await this.dueDateField.fill(details.dueDate);
    }
    await this.saveButton.click();
  }

  async cancelEdit() {
    await this.cancelButton.click();
  }
}
