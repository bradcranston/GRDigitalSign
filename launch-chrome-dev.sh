#!/bin/bash
# Script to launch Chrome with CORS disabled for development
# WARNING: Only use this for development! Never browse the web with these flags.

# Close all Chrome instances first
pkill -f "Google Chrome"

# Wait a moment for Chrome to fully close
sleep 2

# Launch Chrome with CORS disabled
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --disable-web-security \
  --disable-features=VizDisplayCompositor \
  --user-data-dir="/tmp/chrome-dev-session" \
  --allow-running-insecure-content \
  --disable-extensions \
  http://localhost:1234

echo "Chrome launched with CORS disabled for development"
echo "WARNING: Do not browse other websites with this Chrome instance!"
