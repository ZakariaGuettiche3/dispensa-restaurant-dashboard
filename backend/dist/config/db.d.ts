import { Pool } from 'pg';
export declare const pool: Pool;
export declare function query(text: string, params?: unknown[]): Promise<import("pg").QueryResult<any>>;
export declare function connect(): Promise<import("pg").PoolClient>;
export declare function closePool(): Promise<void>;
//# sourceMappingURL=db.d.ts.map