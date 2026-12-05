# Dispensa Backend
# ================

# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env with your database URL and JWT secrets

# Create the database (run once)
createdb dispensa

# Run the schema migration
npm run migrate

# Seed initial data (optional)
npx tsx scripts/seed.ts

# Start development server
npm run dev

# Build for production
npm run build
npm start

# API base URL: http://localhost:5001/auth