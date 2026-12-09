import { buildBusinessReport } from './business-report/core';

const fromHistory = process.argv.includes('--from-history');
void buildBusinessReport({ fromHistory });
