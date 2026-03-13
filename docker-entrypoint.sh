#!/bin/sh
# Initialize database from template if it doesn't exist yet
if [ ! -f /app/data/portfolio.db ]; then
  echo "Initializing database from template..."
  cp /app/data-template/portfolio.db /app/data/portfolio.db
fi

exec "$@"
