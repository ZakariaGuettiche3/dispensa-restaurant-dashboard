import { createApp } from './app.js';
import { pool } from './config/db.js';
const app = createApp();
const PORT = process.env.PORT || 5001;
async function start() {
    try {
        await pool.query('SELECT 1');
        console.log('Database connected');
    }
    catch (err) {
        console.error('Database connection failed:', err);
        process.exit(1);
    }
    app.listen(PORT, () => {
        console.log(`Dispensa backend running on http://localhost:${PORT}`);
    });
}
start();
//# sourceMappingURL=server.js.map