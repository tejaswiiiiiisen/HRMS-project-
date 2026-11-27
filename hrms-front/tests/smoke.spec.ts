import { test, expect } from '@playwright/test';

test.describe('HRMS Smoke Tests', () => {
  test('should redirect to login page and render title', async ({ page }) => {
    // Navigate to homepage which redirects to /login
    await page.goto('/');

    // Assert URL has redirected to login
    await expect(page).toHaveURL(/.*login/);

    // Verify title matches metadata
    await expect(page).toHaveTitle('Sign In | HRMS Portal');
  });
});
