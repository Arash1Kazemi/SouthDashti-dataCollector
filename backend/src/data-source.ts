import { DataSource, DataSourceOptions } from 'typeorm';
import * as dotenv from 'dotenv';
import { join } from 'path';

dotenv.config();

const isCompiled = __filename.endsWith('.js');

const baseConfig: DataSourceOptions = {
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    synchronize: false,
    logging: process.env.DB_LOGGING === 'true',
};

/** Used by the TypeORM CLI (migrations) and the seed script, not by the Nest app. */
export const AppDataSource = new DataSource({
    ...baseConfig,
    entities: [join(__dirname, '**', '*.entity.{ts,js}')],
    // ts-node runs read .ts migrations; the compiled image only has .js.
    migrations: [join(__dirname, 'migrations', isCompiled ? '*.js' : '*.ts')],
    migrationsTableName: 'migrations',
});
