from pathlib import Path

# Ensure data directory exists (needed on cloud deployments like Render)
Path("data").mkdir(exist_ok=True)

from web.server import app  # noqa: E402

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
