import fs from 'fs';
import path from 'path';

const WORKFLOWS_DIR = path.resolve(process.cwd(), '.github/workflows');
const CICD_WORKFLOW_PATH = path.join(WORKFLOWS_DIR, 'ci-cd.yml');
const PACKAGE_JSON_PATH = path.resolve(process.cwd(), 'package.json');

function readWorkflow(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

describe('CI/CD integration pipeline', () => {
  it('defines the CI/CD workflow file in .github/workflows/ci-cd.yml', () => {
    expect(fs.existsSync(CICD_WORKFLOW_PATH)).toBe(true);
    const content = readWorkflow(CICD_WORKFLOW_PATH);
    expect(content).toContain('name: CI/CD Pipeline');
  });

  it('triggers on push and pull_request to main with concurrency cancellation', () => {
    const content = readWorkflow(CICD_WORKFLOW_PATH);
    expect(content).toMatch(/on:\s*\n\s*push:\s*\n\s*branches:\s*\[main\]/);
    expect(content).toMatch(/pull_request:\s*\n\s*branches:\s*\[main\]/);
    expect(content).toContain('concurrency:');
    expect(content).toContain('cancel-in-progress: true');
  });

  it('configures Node.js 20 with npm caching and deterministic npm ci installs', () => {
    const content = readWorkflow(CICD_WORKFLOW_PATH);
    expect(content).toContain('uses: actions/checkout@v4');
    expect(content).toContain('uses: actions/setup-node@v4');
    expect(content).toContain('node-version: "20"');
    expect(content).toContain('cache: "npm"');
    expect(content).toContain('run: npm ci');
  });

  it('runs lint and TypeScript typecheck before automated tests', () => {
    const content = readWorkflow(CICD_WORKFLOW_PATH);
    expect(content).toContain('lint-and-typecheck:');
    expect(content).toContain('run: npm run lint --if-present');
    expect(content).toContain('run: npx tsc --noEmit');
    expect(content).toContain('needs: lint-and-typecheck');
  });

  it('automates Jest tests with CI mode, coverage, and artifact upload', () => {
    const content = readWorkflow(CICD_WORKFLOW_PATH);
    expect(content).toContain('test:');
    expect(content).toContain('run: npm test -- --ci --coverage');
    expect(content).toContain('uses: actions/upload-artifact@v4');
    expect(content).toContain('name: test-coverage');
    expect(content).toContain('path: coverage/');
  });

  it('automates Next.js build after tests pass with Stellar environment variables', () => {
    const content = readWorkflow(CICD_WORKFLOW_PATH);
    expect(content).toContain('build:');
    expect(content).toContain('needs: [lint-and-typecheck, test]');
    expect(content).toContain('NEXT_PUBLIC_STELLAR_NETWORK');
    expect(content).toContain('NEXT_PUBLIC_CONTRACT_ID');
    expect(content).toContain('NEXT_PUBLIC_RPC_URL');
    expect(content).toContain('NEXT_PUBLIC_USDC_ADDRESS');
    expect(content).toContain('run: npm run build --if-present');
    expect(content).toContain('name: nextjs-build');
  });

  it('gates production deployment on main push after build succeeds', () => {
    const content = readWorkflow(CICD_WORKFLOW_PATH);
    expect(content).toContain('deploy:');
    expect(content).toContain('needs: build');
    expect(content).toContain("if: github.ref == 'refs/heads/main' && github.event_name == 'push'");
    expect(content).toContain('environment: production');
    expect(content).toContain('uses: actions/download-artifact@v4');
    expect(content).toContain('VERCEL_TOKEN');
  });

  it('aligns with package.json test script and existing repository workflows', () => {
    const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'));
    expect(pkg.scripts?.test).toBe('jest');
    expect(fs.existsSync(path.join(WORKFLOWS_DIR, 'deploy.yml'))).toBe(true);
    expect(fs.existsSync(path.join(WORKFLOWS_DIR, 'accessibility.yml'))).toBe(true);
    expect(fs.existsSync(path.join(WORKFLOWS_DIR, 'e2e.yml'))).toBe(true);
  });
});
