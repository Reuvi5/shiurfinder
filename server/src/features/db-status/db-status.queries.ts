// The database status page's one query: does the database answer right now?

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { PING_TIMEOUT_MS } from './db-status.constants';

@Injectable()
export class DbStatusQueries {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * True if `SELECT 1` comes back within `timeoutMs`. Never throws. A stopped
   * database doesn't refuse, it just never answers, so without the time limit
   * the page would hang.
   */
  async ping(timeoutMs = PING_TIMEOUT_MS): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const answered = this.prisma.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    );
    const gaveUp = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    try {
      return await Promise.race([answered, gaveUp]);
    } finally {
      clearTimeout(timer);
    }
  }
}
