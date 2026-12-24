import prisma from '../../config/prisma';
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';

export class ForecastService {
  /**
   * Generates a date array between two dates
   */
  private static getDatesInRange(startDateStr: string, endDateStr: string): string[] {
    const dates: string[] = [];
    const curr = new Date(startDateStr);
    const end = new Date(endDateStr);

    // Limit safety to prevent endless loops
    let limit = 0;
    while (curr <= end && limit < 100) {
      dates.push(curr.toISOString().split('T')[0]);
      curr.setDate(curr.getDate() + 1);
      limit++;
    }
    return dates;
  }

  /**
   * Fetch cached market selection recommendations, triggering Python inference for missing dates.
   */
  public static async getMarketSelectionForecast(startDateStr: string, endDateStr: string) {
    const dates = this.getDatesInRange(startDateStr, endDateStr);

    // 1. Query Prisma database for cached forecasts
    let cachedRows = await prisma.marketForecasting.findMany({
      where: { date: { in: dates } },
      orderBy: { date: 'asc' }
    });

    const cachedDates = new Set(cachedRows.map(r => r.date));
    const missingDates = dates.filter(d => !cachedDates.has(d));

    // 2. If any requested dates are missing from the cache, trigger Python calculation
    if (missingDates.length > 0) {
      console.log(`[ForecastService] Missing cached records for dates: ${missingDates.join(', ')}. Running python prediction...`);
      try {
        const candidateScripts = [
          path.join(__dirname, '../../../scripts/predict_market_selection.py'),
          path.join(__dirname, '../../scripts/predict_market_selection.py'),
          path.join(process.cwd(), 'scripts/predict_market_selection.py'),
          path.join(process.cwd(), 'backend/scripts/predict_market_selection.py'),
        ];
        const scriptPath = candidateScripts.find((p: string) => fs.existsSync(p)) || candidateScripts[0];

        const candidatePython = [
          path.join(__dirname, '../../../venv/bin/python'),
          path.join(process.cwd(), 'venv/bin/python'),
          path.join(process.cwd(), 'backend/venv/bin/python'),
        ];
        const foundPython = candidatePython.find((p: string) => fs.existsSync(p));
        const pythonExecutable = foundPython || 'python3';

        const sortedMissing = [...missingDates].sort();
        const minMissing = sortedMissing[0];
        const maxMissing = sortedMissing[sortedMissing.length - 1];

        console.log(`[ForecastService] Executing Python: ${pythonExecutable} ${scriptPath} ${minMissing} ${maxMissing}`);
        const stdout = execFileSync(pythonExecutable, [scriptPath, minMissing, maxMissing], {
          encoding: 'utf-8',
          maxBuffer: 1024 * 1024 * 10
        });

        const output = JSON.parse(stdout);
        if (output.error) {
          throw new Error(output.error);
        }

        if (output.results) {
          const transactions = [];
          for (const dayResult of output.results) {
            const dateVal = dayResult.date;
            const slotsVal = dayResult.slots;

            transactions.push(
              prisma.marketForecasting.upsert({
                where: { date: dateVal },
                update: { slots: slotsVal },
                create: { date: dateVal, slots: slotsVal }
              })
            );
          }
          await prisma.$transaction(transactions);
          console.log(`[ForecastService] Successfully cached ${transactions.length} daily forecasts in DB.`);

          cachedRows = await prisma.marketForecasting.findMany({
            where: { date: { in: dates } },
            orderBy: { date: 'asc' }
          });
        }
      } catch (pythonErr: any) {
        const detail = (pythonErr.stderr ? pythonErr.stderr.toString() : '') || (pythonErr.stdout ? pythonErr.stdout.toString() : '') || pythonErr.message;
        console.error('[ForecastService] Python prediction failed:', detail);
        if (cachedRows.length === 0) {
          throw new Error(`Failed to calculate market selection forecast: ${detail}`);
        }
      }
    }

    // 3. Map database rows to the JSON format expected by the frontend
    const results = cachedRows.map(row => ({
      date: row.date,
      slots: typeof row.slots === 'string' ? JSON.parse(row.slots) : row.slots
    }));

    return { results };
  }
}
