import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import apiRoutes from './routes/index.js';
import { errorHandler } from './middleware/error.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export function createApp() {
    const app = express();
    app.use(helmet());
    app.use(cors({ credentials: true, origin: true }));
    app.use(morgan('dev'));
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(cookieParser());
    // Serve uploaded files
    app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));
    app.get('/health', (_req, res) => {
        res.json({ status: 'ok', service: 'dispensa-backend' });
    });
    app.use('/api', apiRoutes);
    app.use(errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map