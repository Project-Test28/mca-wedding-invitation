/** Every check, in order. Stops at the first failure. */
import { npm } from './lib/run.mjs';

const steps = [['typecheck'], ['lint'], ['test'], ['sql:check'], ['build'], ['budget'], ['test:e2e'], ['scan:secrets']];
for (const [step] of steps) {
  console.log(`\n=== ${step}`);
  const status = npm(['run', '--silent', step]);
  if (status) {
    console.error(`\nverify: "${step}" failed`);
    process.exit(status);
  }
}
console.log('\nverify: all checks passed');
