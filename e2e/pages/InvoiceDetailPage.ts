import { Page, Locator } from '@playwright/test';

export class InvoiceDetailPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly statusBadge: Locator;
  readonly payButton: Locator;
  readonly fundingProgress: Locator;
  readonly recipientList: Locator;
  readonly paymentList: Locator;
  readonly paymentStatus: Locator;
  readonly paymentTimeline: Locator;
  readonly paymentNotifications: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /Invoice #/ });
    this.statusBadge = page.locator('[aria-label*="Status:"]');
    this.payButton = page.locator('button:has-text("Pay")').first();
    this.fundingProgress = page.locator('[role="progressbar"]');
    this.recipientList = page.locator('ul[aria-label="Recipient list"]');
    this.paymentList = page.locator('ul[aria-label="Payment list"]');
    this.paymentStatus = page.locator('[aria-label*="Payment status:"]');
    this.paymentTimeline = page.locator('[aria-label="Payment timeline"]');
    this.paymentNotifications = page.locator('[aria-label="Payment notifications"]');
  }

  async goto(id: string) {
    await this.page.goto(`/invoice/${id}`);
  }

  async clickPay() {
    await this.payButton.click();
  }

  async getPaymentStatus(): Promise<string> {
    return (await this.paymentStatus.textContent()) ?? '';
  }

  async getTimelineEntries(): Promise<string[]> {
    return this.paymentTimeline.locator('li').allTextContents();
  }

  async getPaymentNotifications(): Promise<string[]> {
    return this.paymentNotifications.locator('li').allTextContents();
  }
}
